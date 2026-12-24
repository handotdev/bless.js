// Process-wide public loader data for the optional JS pool. Only immutable
// UTF-8 keys, serialized JSON and integer tickets cross thread boundaries.
// No JS allocation, VM callback or queue operation runs with this lock held.
#include "engine.h"
#include <math.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>

#define SLOTS 512
#define KEY_LIMIT (20u*1024)
struct entry {
    char *key, *data;
    size_t length, size;
    uint64_t token, last;
    double until;
    uint32_t listeners;
    int owner;
    unsigned observers;
    bool stale;
};
static struct entry entries[SLOTS];
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static uint64_t serial;
static size_t used;

static void erase(struct entry *e) {
    used -= e->length + e->size;
    free(e->key);
    free(e->data);
    *e = (struct entry){0};
}
static struct entry *find(uint64_t token) {
    if (token) for (size_t i=0; i<SLOTS; i++)
        if (entries[i].token==token) return &entries[i];
    return NULL;
}
static struct entry *oldest(void) {
    struct entry *best=NULL;
    for (size_t i=0; i<SLOTS; i++) {
        struct entry *e=&entries[i];
        if (e->data && (!best || e->last<best->last)) best=e;
    }
    return best;
}
static bool reserve(size_t extra) {
    if (extra > MAX_BYTES) return false;
    while (used+extra > MAX_BYTES) {
        struct entry *e=oldest();
        if (!e) return false;
        erase(e);
    }
    return true;
}
static char *copy_bytes(const char *source, size_t n) {
    char *p=malloc(n+1);
    if (p) { memcpy(p,source,n); p[n]=0; }
    return p;
}

// A string is a hit. A positive ticket owns the load, a negative ticket
// follows a load already in progress, and zero takes the private path.
static NATIVE(claim) {
    REQUIRE(1);
    struct engine *vm=JS_GetContextOpaque(ctx);
    size_t length, size=0;
    const char *key=JS_ToCStringLen(ctx,&length,argv[0]);
    if (!key) return JS_EXCEPTION;
    char *data=NULL;
    int64_t result=0;
    if (length<=KEY_LIMIT) {
        struct entry *empty=NULL;
        pthread_mutex_lock(&lock);
        double now=monotonic_ms();
        for (size_t i=0; i<SLOTS; i++) {
            struct entry *e=&entries[i];
            if (e->data && e->until<=now) erase(e);
            if (!e->key) { if (!empty) empty=e; continue; }
            if (e->stale || length!=e->length || memcmp(key,e->key,length)) continue;
            if (e->data) {
                e->last=++serial;
                size=e->size;
                data=copy_bytes(e->data,size);
            } else {
                e->observers++;
                e->listeners |= 1u<<vm->index;
                result=-(int64_t)e->token;
            }
            goto done;
        }
        if (!empty) { empty=oldest(); if (empty) erase(empty); }
        if (empty && reserve(length) && (empty->key=copy_bytes(key,length))) {
            used+=length;
            empty->length=length;
            empty->token=++serial;
            empty->owner=vm->index;
            empty->observers=1;
            result=(int64_t)empty->token;
        }
done:
        pthread_mutex_unlock(&lock);
    }
    JS_FreeCString(ctx,key);
    if (!data) return JS_NewInt64(ctx,result);
    JSValue hit=JS_NewStringLen(ctx,data,size);
    free(data);
    return hit;
}

// Tickets are unique for the lifetime of the process. Never substitute data
// from a later generation of the same key for a completed flight.
static NATIVE(peek) {
    REQUIRE(1);
    int64_t token;
    if (JS_ToInt64(ctx,&token,argv[0])) return JS_EXCEPTION;
    size_t size=0;
    char *data=NULL;
    pthread_mutex_lock(&lock);
    struct entry *e=find(token);
    if (e && e->data && e->until>monotonic_ms()) {
        size=e->size;
        data=copy_bytes(e->data,size);
    }
    pthread_mutex_unlock(&lock);
    if (!data) return JS_NULL;
    JSValue hit=JS_NewStringLen(ctx,data,size);
    free(data);
    return hit;
}

static NATIVE(publish) {
    REQUIRE(3);
    struct engine *vm=JS_GetContextOpaque(ctx);
    int64_t token;
    double seconds;
    if (JS_ToInt64(ctx,&token,argv[0]) || JS_ToFloat64(ctx,&seconds,argv[2])) return JS_EXCEPTION;
    size_t size=0;
    const char *data=NULL;
    if (isfinite(seconds) && seconds>0 && JS_IsString(argv[1])) {
        data=JS_ToCStringLen(ctx,&size,argv[1]);
        if (!data) return JS_EXCEPTION;
    }
    bool stored=false;
    uint32_t listeners=0;
    pthread_mutex_lock(&lock);
    struct entry *e=find(token);
    if (e && !e->data && e->owner==vm->index) {
        listeners=e->listeners;
        if (data && !e->stale && reserve(size) && (e->data=copy_bytes(data,size))) {
            used+=size;
            e->size=size;
            e->listeners=0;
            e->last=++serial;
            e->until=monotonic_ms()+seconds*1000;
            stored=true;
        } else erase(e);
    }
    pthread_mutex_unlock(&lock);
    JS_FreeCString(ctx,data);
    if (!stopping()) for (int i=0; i<pool_size(); i++)
        if (listeners & (1u<<i)) wake_worker(i,SHARED_READY,token);
    return JS_NewBool(ctx,stored);
}

static NATIVE(leave) {
    REQUIRE(1);
    int64_t token;
    if (JS_ToInt64(ctx,&token,argv[0])) return JS_EXCEPTION;
    int owner=-1;
    pthread_mutex_lock(&lock);
    struct entry *e=find(token);
    if (e && !e->data && --e->observers==0) { owner=e->owner; erase(e); }
    pthread_mutex_unlock(&lock);
    if (owner>=0 && !stopping()) wake_worker(owner,SHARED_CANCEL,token);
    return JS_UNDEFINED;
}
static NATIVE(invalidate) {
    (void)ctx; (void)argv;
    pthread_mutex_lock(&lock);
    for (size_t i=0; i<SLOTS; i++) {
        struct entry *e=&entries[i];
        if (e->data) erase(e);
        else if (e->key) e->stale=true;
    }
    pthread_mutex_unlock(&lock);
    return JS_UNDEFINED;
}
void close_shared_cache(void) {
    // Called only after every worker has joined.
    for (size_t i=0; i<SLOTS; i++) erase(&entries[i]);
}
void register_shared_cache(JSContext *ctx, JSValue obj) {
    JS_SetPropertyStr(ctx,obj,"workers",JS_NewInt32(ctx,pool_size()));
    if (pool_size()==1) return;
    register_function(ctx,obj,"claim",claim,1);
    register_function(ctx,obj,"peek",peek,1);
    register_function(ctx,obj,"publish",publish,3);
    register_function(ctx,obj,"leave",leave,1);
    register_function(ctx,obj,"invalidate",invalidate,0);
}
