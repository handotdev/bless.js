// Experimental. Only Blood grants a single write on a nonblocking socket.
// A key belongs to one connection for the lifetime of the server. Before
// closing the fd, timing out or starting another request Blood withdraws
// the grant while holding the same lock as the writer. Never hold a slot
// lock while calling application code, queueing a message or allocating.
enum { SLOTS = 512 };
struct permit {
    pthread_mutex_t lock;
    uint64_t key;
    int fd;
    bool started;
    bool used;
};
static struct permit permits[SLOTS];
static pthread_once_t initialize_permits = PTHREAD_ONCE_INIT;
static bool observe_permits;
enum counter { GRANTED, SKIPPED, COMPLETE, PARTIAL, DEFERRED, FAILED, WITHDRAWN, N_COUNTS };
static _Atomic uint64_t counts[N_COUNTS];

static void permit_init(void) {
    for (unsigned i=0;i<SLOTS;i++)
        if (pthread_mutex_init(&permits[i].lock,NULL)!=0) abort();
}

static void permit_begin(void) {
    if (pthread_once(&initialize_permits,permit_init)!=0) abort();
    const char *opt = getenv("VESSEL_EARLY_REPORT");
    observe_permits=opt && strcmp(opt,"1")==0;
    for (unsigned i=0;i<N_COUNTS;i++) atomic_store(&counts[i],0);
}

static void permit_count(enum counter c) {
    if (observe_permits) atomic_fetch_add_explicit(&counts[c],1,memory_order_relaxed);
}

static void permit_offer(uint64_t key,int fd) {
    struct permit *p=&permits[key%SLOTS];
    if (pthread_mutex_trylock(&p->lock)!=0) { permit_count(SKIPPED); return; }
    bool ok=!p->key && fd>=0;
    if (ok) {
        p->fd=fd;
        p->key=key;
        p->used=p->started=false;
    }
    pthread_mutex_unlock(&p->lock);
    permit_count(ok ? GRANTED : SKIPPED);
}

int32_t vessel_withdraw(uint64_t key) {
    struct permit *p=&permits[key%SLOTS];
    if (pthread_mutex_lock(&p->lock)!=0) abort();
    bool match=p->key==key && key!=0;
    bool started=match && p->started;
    if (match) { p->key=0; p->fd=-1; }
    pthread_mutex_unlock(&p->lock);
    if (match) permit_count(WITHDRAWN);
    return started ? 1 : 0;
}

// At most one syscall. Leave the whole buffer and a byte offset on a
// short write. Blood will apply the existing flow control without ever
// resending the prefix. No attempt on a stream, error or oversized reply.
static void permit_send(struct message *m) {
    const size_t n=m->bytes.size;
    if (m->kind!=DONE || !n || n>MAX_HEADERS) return;
    struct permit *p=&permits[m->key%SLOTS];
    if (pthread_mutex_trylock(&p->lock)!=0) { permit_count(DEFERRED); return; }
    if (!p->key || m->key!=p->key || p->used) {
        pthread_mutex_unlock(&p->lock);
        permit_count(DEFERRED);
        return;
    }
    p->used=true;
    ssize_t bytes=write(p->fd,m->bytes.data,n);
    int error=errno;
    p->started=bytes>0;
    pthread_mutex_unlock(&p->lock);
    if (bytes>0 && (size_t)bytes==n) {
        free(m->bytes.data);
        m->bytes=(struct buffer){0};
        permit_count(COMPLETE);
    } else if (bytes>0) {
        m->early=(size_t)bytes;
        permit_count(PARTIAL);
    } else if (bytes==0 || error==EINTR || error==EAGAIN || error==EWOULDBLOCK) {
        permit_count(DEFERRED);
    } else {
        // A failed socket cannot carry a second error response.
        m->kind=DROP;
        permit_count(FAILED);
    }
}

static void permit_end(void) {
    // Blood has swept its clients and all renderer threads have joined.
    unsigned live=0;
    for (unsigned i=0;i<SLOTS;i++) {
        if (permits[i].key) live++;
        permits[i].key=0;
        permits[i].fd=-1;
    }
    if (observe_permits) {
        fprintf(stderr,"Vessel writes:");
        for (unsigned i=0;i<N_COUNTS;i++)
            fprintf(stderr," %llu",(unsigned long long)atomic_load(&counts[i]));
        fprintf(stderr," %u\n",live);
        fflush(stderr);
    }
}
