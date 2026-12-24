// Include the generated queue unchanged. Use real local sockets plus
// controlled short and failed write results on just the client endpoint.
#include <assert.h>
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <signal.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>
static int peer[2];
static int forced_error;
static size_t ceiling;
// Stall exactly one write while the real permit mutex is held.
static pthread_mutex_t hold=PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t reached=PTHREAD_COND_INITIALIZER;
static bool suspend_write,inside_write,can_continue;
static ssize_t checked_write(int fd,const void *data,size_t n) {
    if (fd==peer[0]) {
        if (suspend_write) {
            pthread_mutex_lock(&hold);
            inside_write=true;
            pthread_cond_signal(&reached);
            while (!can_continue) pthread_cond_wait(&reached,&hold);
            pthread_mutex_unlock(&hold);
        }
        if (forced_error) { errno=forced_error; return -1; }
        if (ceiling && n>ceiling) n=ceiling;
    }
    return write(fd,data,n);
}
#define write checked_write
#include "queue.c"
#undef write

// Disable unrelated JS startup, networking and static file lookups.
void run_worker(struct engine *e,int fd) { (void)e; (void)fd; worker_ready(1); }
void close_shared_cache(void) {}
void fetch_shutdown(void) {}
double monotonic_ms(void) { return 1; }
struct item item_at(uint64_t index) { (void)index; abort(); }

static void check_empty(void) {
    char b;
    assert(read(peer[1],&b,1)==-1 && (errno==EAGAIN||errno==EWOULDBLOCK));
}
static void check_bytes(const char *expected) {
    size_t n=strlen(expected);
    char bytes[80];
    assert(n<=sizeof bytes);
    assert(read(peer[1],bytes,n)==(ssize_t)n);
    assert(memcmp(bytes,expected,n)==0);
    check_empty();
}
static void receive_command(int kind,uint64_t key) {
    struct message *m=next_message();
    assert(m && m->kind==kind && m->key==key);
    destroy_message(m);
}
static int offer(uint64_t key) {
    return bless_submit(0,key,1,peer[0],(const uint8_t *)"GET",3,NULL,0);
}
static void submit(uint64_t key) {
    assert(offer(key)==0);
    receive_command(SUBMIT,key);
}
static void respond(uint64_t key,int kind,const char *text) {
    size_t n=strlen(text);
    struct buffer bytes={malloc(n),n,n};
    assert(bytes.data);
    memcpy(bytes.data,text,n);
    reply(key,kind,&bytes);
    assert(bytes.data==NULL);
}
static void pick(uint64_t key,int kind,size_t length) {
    assert(bless_pick()==key);
    assert(bless_kind()==kind);
    assert(bless_length()==length);
}
static void normal(void) {
    submit(21);
    respond(21,DONE,"fresh");
    check_bytes("fresh");
    pick(21,DONE,0);
    assert(vessel_write_reply(peer[0])==0);
    bless_release();
    check_empty();
    // Reuse the same open connection, but do not send the final
    // stream message before Blood has acknowledged the previous chunk.
    submit(21);
    respond(21,PIECE,"first");
    check_empty();
    pick(21,PIECE,5);
    assert(vessel_write_reply(peer[0])==5);
    bless_release();
    check_bytes("first");
    bless_drain(0,21);
    receive_command(DRAIN,21);
    respond(21,DONE,"end");
    check_empty();
    pick(21,DONE,3);
    assert(vessel_write_reply(peer[0])==3);
    bless_release();
    check_bytes("end");
}
static void partial(void) {
    submit(22);
    ceiling=4;
    respond(22,DONE,"part:remains");
    ceiling=0;
    check_bytes("part");
    pick(22,DONE,12);
    // The listener gets exactly the old offset. Its next write owns
    // the suffix, including when the same fd becomes writable again.
    int64_t already=vessel_write_reply(peer[0]);
    assert(already==4);
    uint8_t pending[12];
    assert(bless_take(pending,sizeof pending)==0);
    bless_release();
    check_empty();
    assert(write(peer[0],pending+already,12-already)==8);
    check_bytes(":remains");
}
static void errors(void) {
    int transient[]={EAGAIN,EINTR,EWOULDBLOCK};
    for (unsigned i=0;i<3;i++) {
        submit(23);
        forced_error=transient[i];
        respond(23,DONE,"again");
        forced_error=0;
        check_empty();
        pick(23,DONE,5);
        assert(vessel_write_reply(peer[0])==5);
        bless_release();
        check_bytes("again");
    }
    submit(23);
    forced_error=EPIPE;
    respond(23,DONE,"broken");
    forced_error=0;
    pick(23,DROP,6);
    assert(vessel_write_reply(peer[0])<0);
    bless_release();
    check_empty();
    submit(24);
    const size_t n=MAX_HEADERS+1;
    struct buffer big={calloc(n,1),n,n};
    assert(big.data);
    reply(24,DONE,&big);
    check_empty();
    pick(24,DONE,n);
    bless_release();
}
static void cancel(void) {
    submit(25);
    bless_cancel(0,25);
    receive_command(CANCEL,25);
    // Same slot and same fd number, with a different connection token.
    submit(25+SLOTS);
    respond(25,DONE,"late");
    check_empty();
    pick(25,DONE,4);
    bless_release();
    respond(25+SLOTS,DONE,"new");
    check_bytes("new");
    pick(25+SLOTS,DONE,0);
    bless_release();
    // A timeout after a write must suppress a second HTTP status.
    submit(27);
    respond(27,DONE,"committed");
    assert(vessel_withdraw(27)==1);
    bless_cancel(0,27);
    receive_command(CANCEL,27);
    pick(27,DONE,0);
    bless_release();
    check_bytes("committed");
    submit(28);
    assert(vessel_withdraw(28)==0);
    respond(28,DONE,"too late");
    check_empty();
    pick(28,DONE,8);
    bless_release();
}
static void *write_one(void *arg) {
    respond(*(const uint64_t *)arg,DONE,"finish");
    return NULL;
}
static void in_progress(void) {
    uint64_t key=30;
    pthread_t t;
    submit(key);
    suspend_write=true;
    assert(!pthread_create(&t,NULL,write_one,&key));
    pthread_mutex_lock(&hold);
    while (!inside_write) pthread_cond_wait(&reached,&hold);
    // Verify that the socket cannot be reassigned even before the first
    // byte reaches the peer. Give another connection the same table slot.
    assert(pthread_mutex_trylock(&permits[key%SLOTS].lock)==EBUSY);
    permit_offer(key+SLOTS,peer[0]);
    check_empty();
    can_continue=true;
    pthread_cond_signal(&reached);
    pthread_mutex_unlock(&hold);
    // Even if the listener times out before the completion is queued,
    // withdrawal must see that a prefix went out and suppress a 504.
    assert(vessel_withdraw(key)==1);
    assert(!pthread_join(t,NULL));
    suspend_write=false;
    check_bytes("finish");
    pick(key,DONE,0);
    bless_release();
    // The successor can now deliver normally on the same socket number.
    submit(key+SLOTS);
    respond(key+SLOTS,DONE,"next");
    check_bytes("next");
    pick(key+SLOTS,DONE,0);
    bless_release();
    puts("revocation during write guarded");
}
static void limits(void) {
    submit(31);
    submit(31+SLOTS);
    respond(31+SLOTS,DONE,"later");
    check_empty();
    pick(31+SLOTS,DONE,5);
    assert(vessel_write_reply(peer[0])==5);
    bless_release();
    check_bytes("later");
    respond(31,DONE,"first");
    check_bytes("first");
    pick(31,DONE,0);
    bless_release();
    for (unsigned i=0;i<MAX_PENDING;i++) assert(offer(1024+i)==0);
    assert(offer(1024+MAX_PENDING)==-1);
    assert(permits[MAX_PENDING].key==0);
    for (unsigned i=0;i<MAX_PENDING;i++) {
        receive_command(SUBMIT,1024+i);
        assert(vessel_withdraw(1024+i)==0);
    }
}

// Repeatedly overlap the two ends of the same handoff. Whichever thread
// takes the permit first determines whether any bytes can reach the peer.
enum { TURNS=12000 };
static pthread_cond_t cond=PTHREAD_COND_INITIALIZER;
static pthread_mutex_t gate=PTHREAD_MUTEX_INITIALIZER;
static unsigned sent,done;
static void *writer(void *arg) {
    (void)arg;
    for (unsigned i=1;i<=TURNS;i++) {
        pthread_mutex_lock(&gate);
        while (sent<i) pthread_cond_wait(&cond,&gate);
        pthread_mutex_unlock(&gate);
        respond(i+2048,DONE,"turn");
        pthread_mutex_lock(&gate);
        done=i;
        pthread_cond_broadcast(&cond);
        pthread_mutex_unlock(&gate);
    }
    return NULL;
}
static void overlap(void) {
    pthread_t t;
    assert(!pthread_create(&t,NULL,writer,NULL));
    unsigned writes=0;
    for (unsigned i=1;i<=TURNS;i++) {
        uint64_t key=i+2048;
        submit(key);
        pthread_mutex_lock(&gate);
        sent=i;
        pthread_cond_broadcast(&cond);
        if (i%3==0) while (done<i) pthread_cond_wait(&cond,&gate);
        if (i%3==1) assert(vessel_withdraw(key)==0);
        pthread_mutex_unlock(&gate);
        bool started=vessel_withdraw(key)!=0;
        pthread_mutex_lock(&gate);
        while (done<i) pthread_cond_wait(&cond,&gate);
        pthread_mutex_unlock(&gate);
        if (started) { writes++; check_bytes("turn"); }
        else check_empty();
        pick(key,DONE,started?0:4);
        bless_release();
    }
    assert(!pthread_join(t,NULL));
    assert(writes>=TURNS/3 && TURNS-writes>=TURNS/3);
    printf("overlap %u sent %u canceled %u\n",TURNS,writes,TURNS-writes);
}
int main(void) {
    signal(SIGPIPE,SIG_IGN);
    assert(!socketpair(AF_UNIX,SOCK_STREAM,0,peer));
    for (int i=0;i<2;i++) assert(!fcntl(peer[i],F_SETFL,O_NONBLOCK));
    assert(bless_start(1)>=0);
    mailbox=&incoming[0];
    normal();
    partial();
    errors();
    cancel();
    limits();
    in_progress();
    overlap();
    assert(!bless_pick() && !next_message());
    for (unsigned i=0;i<SLOTS;i++) assert(!permits[i].key);
    assert(atomic_load(&counts[GRANTED])==atomic_load(&counts[WITHDRAWN]));
    bless_stop();
    close(peer[0]);
    close(peer[1]);
    puts("PASS");
    return 0;
}
