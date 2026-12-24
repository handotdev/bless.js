// Blood assigns a fresh correlation ID per HTTP exchange. Only numbers
// and fixed categories cross the log boundary. A single bounded queue
// keeps filesystem I/O off the listener and the rendering threads.
#include "engine.h"
#include <inttypes.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#define RECORDS 1024
#define MAX_LOG_SIZE (64u * 1024u * 1024u)
struct record {
    int64_t at;
    uint64_t id, us;
    int status, outcome, worker, phase, cause, code, operation;
};
static FILE *dest;
static pthread_t writer;
static pthread_mutex_t lock=PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t ready=PTHREAD_COND_INITIALIZER;
static struct record records[RECORDS];
static unsigned first, size;
static bool finishing;
static uint64_t sequence;
static atomic_uint_fast64_t dropped;
static const char *const outcomes[]={"complete","disconnect","timeout","overload","rejected","shutdown","stream_error"};
static const char *const phases[]={"request","modules","load","serialization","render","api","stream"};
static const char *const causes[]={"exception","sqlite_busy","sqlite","deadline","cpu","capacity","transaction"};
static const char *const operations[]={"none","open","wal","exec","get","all","run"};

uint64_t lost_events(void) { return atomic_load_explicit(&dropped,memory_order_relaxed); }
static void lost(void) { atomic_fetch_add_explicit(&dropped,1,memory_order_relaxed); }

static int encode_record(char *line,size_t limit,const struct record *r) {
    if (r->worker<0)
        return snprintf(line,limit,
            "{\"v\":1,\"event\":\"http\",\"at\":%" PRId64 ",\"id\":\"%" PRIu64 "\","
            "\"status\":%d,\"outcome\":\"%s\",\"us\":%" PRIu64 "}\n",
            r->at,r->id,r->status,outcomes[r->outcome],r->us);
    return snprintf(line,limit,
        "{\"v\":1,\"event\":\"error\",\"at\":%" PRId64 ",\"id\":\"%" PRIu64 "\","
        "\"worker\":%d,\"phase\":\"%s\",\"cause\":\"%s\",\"sqlite\":%d,\"operation\":\"%s\"}\n",
        r->at,r->id,r->worker,phases[r->phase],causes[r->cause],r->code,operations[r->operation]);
}
static void *write_events(void *unused) {
    (void)unused;
    char line[384];
    bool full=false;
    struct stat st;
    uint64_t bytes=fstat(fileno(dest),&st)==0 ? (uint64_t)st.st_size : MAX_LOG_SIZE;
    for (;;) {
        pthread_mutex_lock(&lock);
        while (!size && !finishing) pthread_cond_wait(&ready,&lock);
        if (!size) { pthread_mutex_unlock(&lock); break; }
        struct record r=records[first];
        first=(first+1)%RECORDS; --size;
        pthread_mutex_unlock(&lock);
        if (full) { lost(); continue; }
        int n=encode_record(line,sizeof line,&r);
        if (n<=0 || n>=(int)sizeof line || bytes+(size_t)n>MAX_LOG_SIZE ||
            fwrite(line,1,(size_t)n,dest)!=(size_t)n || fflush(dest)) {
            full=true;
            lost();
            fputs("Bless: request log reached its size limit or failed. Check storage and rotate before restart.\n",stderr);
        } else bytes+=(size_t)n;
    }
    return NULL;
}

bool start_events(void) {
    // A random starting point and listener-local counter. These IDs are
    // public diagnostics, never authentication material.
#ifdef __APPLE__
    arc4random_buf(&sequence,sizeof sequence);
#else
    if (getentropy(&sequence,sizeof sequence)) return false;
#endif
    first=size=0; finishing=false;
    atomic_store(&dropped,0);
    const char *name=getenv("VESSEL_LOG_FILE") ? "VESSEL_LOG_FILE" : "BLESS_LOG_FILE";
    const char *path=getenv(name);
    if (!path || !*path) return true;
    dest=output_file(name);
    if (!dest) return false;
    if (pthread_create(&writer,NULL,write_events,NULL)) {
        fclose(dest); dest=NULL;
        fputs("Bless: could not start the request log writer.\n",stderr);
        return false;
    }
    return true;
}
void stop_events(void) {
    if (!dest) return;
    pthread_mutex_lock(&lock);
    finishing=true;
    pthread_cond_signal(&ready);
    pthread_mutex_unlock(&lock);
    pthread_join(writer,NULL);
    fclose(dest);
    dest=NULL;
    if (lost_events()) fprintf(stderr,"Bless: dropped %" PRIu64 " diagnostic events.\n",lost_events());
}
static void record(struct record r) {
    if (!dest) return;
    r.at=(int64_t)time(NULL);
    pthread_mutex_lock(&lock);
    if (size==RECORDS) lost();
    else {
        records[(first+size)%RECORDS]=r;
        if (!size++) pthread_cond_signal(&ready);
    }
    pthread_mutex_unlock(&lock);
}

uint64_t bless_request_id(void) {
    if (!++sequence) ++sequence;
    return sequence;
}
void bless_complete(uint64_t id,uint64_t status,uint64_t outcome,uint64_t us) {
    if (!dest || !id || status>599 || outcome>=sizeof outcomes/sizeof *outcomes) return;
    record((struct record){.worker=-1, .id=id, .status=(int)status, .outcome=(int)outcome, .us=us});
}
void report_fault(struct engine *e,struct request *r,int phase,int cause,int code,int operation) {
    if ((unsigned)phase>=sizeof phases/sizeof *phases || (unsigned)cause>=sizeof causes/sizeof *causes ||
        (unsigned)operation>=sizeof operations/sizeof *operations || code<0 || code>65535) return;
    if (r->reported) return;
    r->reported=true;
    ++e->faults;
    if (cause==3 || cause==4) ++e->timeouts;
    record((struct record){.worker=e->index, .id=r->request_id, .phase=phase,
        .cause=cause, .code=code, .operation=operation});
    if (dest) return;
    double now=monotonic_ms();
    if (now-e->last_fault>=1000) { e->last_fault=now; e->fault_burst=0; }
    if (++e->fault_burst>16) return;
    if (code) fprintf(stderr,"Bless · %s failed. SQLite %s (%d), request %" PRIu64 ", worker %d.\n",
        phases[phase],operations[operation],code,r->request_id,e->index);
    else fprintf(stderr,"Bless · %s failed. %s, request %" PRIu64 ", worker %d.\n",
        phases[phase],causes[cause],r->request_id,e->index);
}
