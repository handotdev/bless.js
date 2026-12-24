// Blood owns the public sockets. Queue pipes carry a single wake byte
// each, never HTTP data. The corresponding FIFO owns the actual allocations.
#include "engine.h"
#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

struct queue {
    pthread_mutex_t lock;
    int fd[2];
    struct message *head, *tail;
    size_t count, bytes, max_depth;
};
#define MAX_WORKERS 16
static struct queue incoming[MAX_WORKERS];
static _Thread_local struct queue *mailbox;
static size_t workers;
static int requested;
int pool_size(void) { return requested; }
static struct queue outgoing = { .lock = PTHREAD_MUTEX_INITIALIZER };
static pthread_t threads[MAX_WORKERS];
static atomic_bool shutdown_requested;
static pthread_mutex_t starting = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t initialized = PTHREAD_COND_INITIALIZER;
static size_t started;
static bool failed;
static struct message *current;

// Across ALL connections and workers. Each admission transfers one charge
// to the object that owns those bytes until delivery, failure or cancellation.
// This bounds retained payloads, not VM heaps, allocators or kernel buffers.
#define PAYLOAD_BUDGET (64u * 1024u * 1024u)
static _Atomic uint64_t retained[POOLS], refused;
uint64_t reserved_bytes(unsigned pool) {
    return atomic_load_explicit(&retained[pool],memory_order_relaxed);
}
uint64_t refused_reservations(void) {
    return atomic_load_explicit(&refused,memory_order_relaxed);
}
static void over_capacity(void) {
    atomic_fetch_add_explicit(&refused,1,memory_order_relaxed);
}
int32_t bless_reserve(uint64_t pool, uint64_t bytes) {
    if (pool>=POOLS) return -1;
    uint64_t used=reserved_bytes((unsigned)pool);
    do {
        if (bytes>PAYLOAD_BUDGET-used) { over_capacity(); return -1; }
    } while (!atomic_compare_exchange_weak_explicit(&retained[pool],&used,used+bytes,
                                                     memory_order_relaxed,memory_order_relaxed));
    return 0;
}
void bless_unreserve(uint64_t pool, uint64_t bytes) {
    if (!bytes) return;
    if (pool>=POOLS || atomic_fetch_sub_explicit(&retained[pool],bytes,memory_order_relaxed)<bytes)
        abort(); // an internal accounting error must never wrap a quota
}

static void *allocate(size_t n) {
    void *p = calloc(1, n);
    if (!p) { fputs("Bless native allocation failed\n",stderr); abort(); }
    return p;
}
static int open_queue(struct queue *q) {
    if (pipe(q->fd)) return -1;
    q->max_depth = 0;
    for (int i=0; i<2; ++i) {
        if (fcntl(q->fd[i],F_SETFL,O_NONBLOCK) || fcntl(q->fd[i],F_SETFD,FD_CLOEXEC)) {
            close(q->fd[0]); close(q->fd[1]); return -1;
        }
    }
    return 0;
}
void destroy_message(struct message *msg) {
    if (!msg) return;
    bless_unreserve(INPUTS,msg->input_charge);
    free(msg->bytes.data);
    free(msg);
}
static bool push(struct queue *q, struct message *msg) {
    pthread_mutex_lock(&q->lock);
    // Never block the public listener behind a slow worker. Reserve capacity
    // for cancellation and drain messages, which release existing work.
    if (q != &outgoing && msg->kind == SUBMIT &&
       (q->count >= MAX_PENDING || q->bytes + msg->bytes.size > 32*1024*1024)) {
        over_capacity();
        pthread_mutex_unlock(&q->lock);
        destroy_message(msg);
        return false;
    }
    if (q == &outgoing && q->bytes + msg->bytes.size > PAYLOAD_BUDGET) {
        over_capacity();
        free(msg->bytes.data);
        msg->bytes = (struct buffer){0};
        msg->kind = DROP;
    }
    if (q->tail) q->tail->next = msg;
    else {
        q->head = msg;
        while (write(q->fd[1], "!", 1) < 0 && errno == EINTR) {}
    }
    q->tail = msg;
    q->count++;
    if (msg->kind != STOP && q->count > q->max_depth) q->max_depth = q->count;
    q->bytes += msg->bytes.size;
    pthread_mutex_unlock(&q->lock);
    return true;
}
static struct message *pop(struct queue *q) {
    pthread_mutex_lock(&q->lock);
    struct message *msg = q->head;
    if (msg) {
        q->head = msg->next;
        if (!q->head) {
            char wake;
            while (read(q->fd[0], &wake, 1) < 0 && errno == EINTR) {}
            q->tail = NULL;
        }
        q->count--;
        q->bytes -= msg->bytes.size;
        msg->next = NULL;
    }
    pthread_mutex_unlock(&q->lock);
    return msg;
}
static void close_queue(struct queue *q) {
    struct message *m;
    while ((m=pop(q))) destroy_message(m);
    close(q->fd[0]); close(q->fd[1]);
}
size_t queue_size(size_t *peak, int *stop_pending) {
    pthread_mutex_lock(&mailbox->lock);
    size_t n = mailbox->count;
    // The shutdown wake byte is not a waiting application message. Report
    // it separately so an idle worker's last sample has no apparent backlog.
    *stop_pending = mailbox->tail && mailbox->tail->kind == STOP;
    n -= *stop_pending;
    *peak = mailbox->max_depth;
    mailbox->max_depth = n;
    pthread_mutex_unlock(&mailbox->lock);
    return n;
}
struct message *next_message(void) { return pop(mailbox); }
bool stopping(void) { return atomic_load(&shutdown_requested); }

void wake_worker(size_t index, int kind, uint64_t key) {
    if (index>=workers) return;
    struct message *m = allocate(sizeof *m);
    m->kind = kind;
    m->key = key;
    push(&incoming[index],m);
}
void worker_ready(int status) {
    pthread_mutex_lock(&starting);
    ++started;
    if (status!=1) failed=true;
    pthread_cond_signal(&initialized);
    pthread_mutex_unlock(&starting);
}
static void *work(void *address) {
    mailbox=address;
    struct engine e = {.index=(int)(mailbox-incoming)};
    run_worker(&e,mailbox->fd[0]);
    return NULL;
}
void bless_stop(void) {
    atomic_store(&shutdown_requested,true);
    for (size_t i=0;i<workers;i++) wake_worker(i,STOP,0);
    for (size_t i=0;i<workers;i++) pthread_join(threads[i],NULL);
    for (size_t i=0;i<workers;i++) {
        close_queue(&incoming[i]);
        pthread_mutex_destroy(&incoming[i].lock);
    }
    workers=0;
    close_shared_cache();
    fetch_shutdown();
    destroy_message(current);
    current=NULL;
    close_queue(&outgoing);
    stop_events();
}
int32_t bless_start(uint64_t count) {
    if (count<1 || count>MAX_WORKERS || workers) return -1;
    for (unsigned i=0;i<POOLS;i++) if (reserved_bytes(i)) return -1;
    atomic_store(&refused,0);
    started=0; failed=false;
    requested=(int)count;
    atomic_store(&shutdown_requested,false);
    if (open_queue(&outgoing)) return -1;
    if (!start_events()) { close_queue(&outgoing); return -1; }
    pthread_attr_t attr;
    pthread_attr_init(&attr);
    pthread_attr_setstacksize(&attr,8*1024*1024);
    for (size_t i=0;i<count;i++) {
        struct queue *q=&incoming[i];
        if (pthread_mutex_init(&q->lock,NULL)) break;
        if (open_queue(q)) { pthread_mutex_destroy(&q->lock); break; }
        if (pthread_create(&threads[i],&attr,work,q)) {
            close_queue(q); pthread_mutex_destroy(&q->lock); break;
        }
        workers++;
    }
    pthread_attr_destroy(&attr);
    pthread_mutex_lock(&starting);
    while (started<workers) pthread_cond_wait(&initialized,&starting);
    bool ok = !failed && workers==count;
    pthread_mutex_unlock(&starting);
    if (ok) return outgoing.fd[0];
    bless_stop();
    return -1;
}
int32_t bless_submit(uint64_t index, uint64_t key, uint64_t request_id, uint64_t route_ns, const uint8_t *head, size_t n, const uint8_t *body, size_t m) {
    if (index>=workers || n > 32768 || m > 1048576 || !n || !key || stopping()) return -1;
    if (bless_reserve(INPUTS,n+1+m)) return -1;
    struct message *msg = allocate(sizeof *msg);
    msg->input_charge=n+1+m;
    msg->key = key; msg->request_id = request_id; msg->route_ns = route_ns;
    msg->start = monotonic_ms();
    msg->head_len = n;
    msg->bytes = (struct buffer){allocate(n+1+m),n+1+m,n+1+m};
    memcpy(msg->bytes.data,head,n);
    if (m) memcpy(msg->bytes.data+n+1,body,m);
    return push(&incoming[index],msg) ? 0 : -1;
}
void bless_cancel(uint64_t index, uint64_t key) { wake_worker(index,CANCEL,key); }
void bless_drain(uint64_t index, uint64_t key) { wake_worker(index,DRAIN,key); }
void reply(uint64_t key, int kind, struct buffer *bytes, int status) {
    struct message *msg = allocate(sizeof *msg);
    msg->key = key; msg->kind = kind; msg->status=status;
    if (bytes) { msg->bytes = *bytes; *bytes = (struct buffer){0}; }
    push(&outgoing,msg);
}
uint64_t bless_pick(void) {
    current = pop(&outgoing);
    return current ? current->key : 0;
}
int32_t bless_kind(void) { return current ? current->kind : -1; }
uint64_t bless_status(void) { return current ? (uint64_t)current->status : 0; }
uint64_t bless_length(void) { return current ? current->bytes.size : 0; }
int32_t bless_take(uint8_t *dst, size_t n) {
    if (!current || current->bytes.size != n) return -1;
    if (n) memcpy(dst,current->bytes.data,n);
    return 0;
}
void bless_release(void) { destroy_message(current); current = NULL; }
