#include "engine.h"
#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>
#ifdef __linux__
#include <sys/random.h>
#endif

double monotonic_ms(void) {
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC,&t);
    return t.tv_sec*1000.0 + t.tv_nsec/1.0e6;
}
static double thread_ms(void) {
    struct timespec t;
    if (clock_gettime(CLOCK_THREAD_CPUTIME_ID,&t)) return -1;
    return t.tv_sec*1000.0 + t.tv_nsec/1.0e6;
}
static void begin_turn(struct engine *e) {
    const double now=monotonic_ms(), cpu=thread_ms();
    e->deadline=now+1500;
    e->cpu_deadline=cpu<0 ? 0 : cpu+1500;
    e->wall_deadline=now+7000;
}
bool expired(struct engine *e) {
    if (stopping()) return true;
    const double now=monotonic_ms();
    if (now<e->deadline) return false;
    // A stopped or descheduled thread must not spend its entire CPU budget
    // waiting for the OS. Bound elapsed time separately. Use the old elapsed
    // limit if the thread CPU clock is unavailable, including at startup.
    if (!e->cpu_deadline || now>=e->wall_deadline) return true;
    const double cpu=thread_ms();
    if (cpu<0 || cpu>=e->cpu_deadline) return true;
    // One thread can consume at most one millisecond of CPU per millisecond
    // elapsed. Short turns need only one CPU reading, even with many jobs.
    e->deadline=fmin(e->wall_deadline,now+(e->cpu_deadline-cpu));
    return false;
}
static int interrupt(JSContext *ctx, void *opaque) {
    (void)ctx;
    struct engine *e = opaque;
    if (expired(e)) { e->interrupted = true; return 1; }
    return 0;
}
static void report_error(JSContext *ctx, const char *where) {
    JSValue ex = JS_GetException(ctx);
    fprintf(stderr, "Bless: %s failed.\n", where);
    // Detailed application exceptions can contain secrets. Only show them
    // on stderr when the local operator explicitly opts into debugging.
    if (getenv("BLESS_DEBUG")) {
        JSValue stack = JS_GetPropertyStr(ctx,ex,"stack");
        const char *message = JS_ToCString(ctx,ex), *trace = JS_ToCString(ctx,stack);
        fprintf(stderr,"%s\n%s\n",message ? message : "error",trace ? trace : "");
        JS_FreeCString(ctx,trace); JS_FreeCString(ctx,message); JS_FreeValue(ctx,stack);
    }
    JS_FreeValue(ctx,ex);
}
void invoke(struct engine *e, JSValue fn, int n, JSValue *args) {
    e->executing = 0;
    JSValue value = JS_Call(e->ctx,fn,JS_UNDEFINED,n,args);
    end_db_turn(e);
    if (JS_IsException(value)) report_error(e->ctx, "JavaScript callback");
    JS_FreeValue(e->ctx,value);
    for (int i=0;i<n;i++) JS_FreeValue(e->ctx,args[i]);
}
void drain_jobs(struct engine *e) {
    JSContext *ctx = NULL;
    for (int i=0; i<1024 && !e->interrupted && !stopping(); ++i) {
        e->executing = 0;
        int rc = JS_ExecutePendingJob(e->rt,&ctx);
        end_db_turn(e);
        if (!rc) break;
        if (rc < 0) report_error(ctx, "JavaScript job");
        if (e->interrupted) break;
    }
    if (e->interrupted) {
        e->errors++;
        e->interrupted = false;
        e->deadline = monotonic_ms()+100;
        e->cpu_deadline = 0;
        fputs("Bless: JavaScript exceeded the execution time limit.\n",stderr);
        // QuickJS interrupts the current job. Only end an identified
        // application turn. An unattributed callback keeps its ordinary
        // request deadline. Other calls on this worker are independent.
        for (struct request *r=e->requests; r; r=r->next) {
            if (r->id!=e->executing) continue;
            struct buffer timeout={0};
            report_fault(e,r,0,4,0,0);
            if (!r->streaming && format(&timeout,"HTTP/1.1 504 Gateway Timeout\r\nCache-Control: no-store\r\n"
                    "X-Bless-Engine: standalone\r\nX-Vessel-Request-Id: %llu\r\nContent-Length: 0\r\n"
                    "Connection: close\r\n\r\n",(unsigned long long)r->request_id))
                reply(r->key,CLOSING,&timeout,504);
            else { free(timeout.data); reply(r->key,DROP,NULL,0); }
            cancel_request(e,r->key);
            break;
        }
    }
}
static NATIVE(executing) {
    REQUIRE(1);
    struct engine *e=JS_GetContextOpaque(ctx);
    if (JS_ToInt64(ctx,&e->executing,argv[0])) return JS_EXCEPTION;
    return JS_UNDEFINED;
}

static NATIVE(now) {
    (void)argv;
    return JS_NewFloat64(ctx,monotonic_ms());
}
static NATIVE(cwd) {
    (void)argv;
    char *path=getcwd(NULL,0);
    if (!path) return JS_ThrowPlainError(ctx,"Working directory unavailable");
    JSValue result=JS_NewString(ctx,path);
    free(path);
    return result;
}
static NATIVE(env) {
    REQUIRE(1);
    const char *key = JS_ToCString(ctx,argv[0]);
    if (!key) return JS_EXCEPTION;
    const char *val = getenv(key);
    JS_FreeCString(ctx,key);
    return val ? JS_NewString(ctx,val) : JS_UNDEFINED;
}
static NATIVE(log_message) {
    REQUIRE(1);
    const char *line = JS_ToCString(ctx,argv[0]);
    if (!line) return JS_EXCEPTION;
    fprintf(stderr,"%s\n",line);
    JS_FreeCString(ctx,line);
    return JS_UNDEFINED;
}
static NATIVE(encode) {
    REQUIRE(1);
    size_t n;
    const char *data = JS_ToCStringLen(ctx,&n,argv[0]);
    if (!data) return JS_EXCEPTION;
    JSValue result = JS_NewUint8ArrayCopy(ctx,(const uint8_t *)data,n);
    JS_FreeCString(ctx,data);
    return result;
}
static NATIVE(decode) {
    REQUIRE(1);
    size_t n = 0;
    const uint8_t *data = JS_GetUint8Array(ctx,&n,argv[0]);
    if (!data && JS_HasException(ctx)) return JS_EXCEPTION;
    return JS_NewStringLen(ctx,data ? (const char *)data : "",n);
}
static NATIVE(random_bytes) {
    REQUIRE(1);
    uint64_t n;
    if (JS_ToIndex(ctx,&n,argv[0])) return JS_EXCEPTION;
    if (n > 65536) return JS_ThrowRangeError(ctx,"Random byte limit exceeded");
    uint8_t buf[65536];
#ifdef __APPLE__
    arc4random_buf(buf,(size_t)n);
#else
    for (size_t i=0; i<n;) {
        ssize_t m = getrandom(buf+i,n-i,0);
        if (m < 0 && errno == EINTR) continue;
        if (m <= 0) return JS_ThrowPlainError(ctx,"System random source unavailable");
        i += m;
    }
#endif
    return JS_NewUint8ArrayCopy(ctx,buf,(size_t)n);
}
static NATIVE(directory) {
    REQUIRE(2);
    int32_t mode;
    if (JS_ToInt32(ctx,&mode,argv[1])) return JS_EXCEPTION;
    size_t n;
    const char *value = JS_ToCStringLen(ctx,&n,argv[0]);
    if (!value) return JS_EXCEPTION;
    char *path = n && n < 4096 && strlen(value) == n ? strdup(value) : NULL;
    JS_FreeCString(ctx,value);
    if (!path) return JS_ThrowTypeError(ctx,"Invalid directory");
    bool ok = true;
    for (size_t i=1; i<=n; ++i) {
        if (i<n && path[i]!='/') continue;
        path[i]=0;
        if (mkdir(path,mode&0777)) {
            struct stat st;
            if (errno!=EEXIST || stat(path,&st) || !S_ISDIR(st.st_mode)) { ok=false; break; }
        }
        path[i]='/';
    }
    free(path);
    if (!ok) return JS_ThrowPlainError(ctx,"Cannot create data directory");
    return JS_UNDEFINED;
}
static NATIVE(schedule) {
    REQUIRE(2);
    struct engine *e = JS_GetContextOpaque(ctx);
    double ms;
    if (JS_ToFloat64(ctx,&ms,argv[0])) return JS_EXCEPTION;
    if (!JS_IsFunction(ctx,argv[1]) || !isfinite(ms) || ms<0 || ms>2147483647)
        return JS_ThrowTypeError(ctx,"Invalid timer");
    if (e->timers >= 4096) return JS_ThrowRangeError(ctx,"Too many timers");
    struct timer *t = calloc(1,sizeof *t);
    if (!t) return JS_ThrowOutOfMemory(ctx);
    t->due = monotonic_ms()+ms;
    t->id = ++e->serial;
#ifdef VESSEL_CONTINUATIONS
    t->owner = vessel_context(ctx);
#endif
    t->fn = JS_DupValue(ctx,argv[1]);
    struct timer **p = &e->first;
    while (*p && (*p)->due <= t->due) p = &(*p)->next;
    t->next = *p; *p = t; ++e->timers;
    return JS_NewInt64(ctx,t->id);
}
static void pop_timer(struct engine *e, struct timer **p, bool run) {
    struct timer *t = *p;
    *p = t->next; --e->timers;
    if (run) {
#ifdef VESSEL_CONTINUATIONS
        e->executing=t->owner;
        JSValue value=vessel_timer_call(e->ctx,t->fn,t->owner);
        end_db_turn(e);
        if (JS_IsException(value)) report_error(e->ctx,"JavaScript timer");
        JS_FreeValue(e->ctx,value);
#else
        invoke(e,t->fn,0,NULL);
#endif
    }
    JS_FreeValue(e->ctx,t->fn);
    free(t);
}
static NATIVE(cancel_timer) {
    REQUIRE(1);
    struct engine *e = JS_GetContextOpaque(ctx);
    int64_t id;
    if (JS_ToInt64(ctx,&id,argv[0])) return JS_EXCEPTION;
    struct timer **p = &e->first;
    while (*p && (*p)->id != id) p = &(*p)->next;
    if (*p) pop_timer(e,p,false);
    return JS_UNDEFINED;
}

void register_function(JSContext *ctx, JSValue obj, const char *name, JSCFunction *fn, int n) {
    JS_SetPropertyStr(ctx,obj,name,JS_NewCFunction(ctx,fn,name,n));
}
FILE *output_file(const char *name) {
    const char *path = getenv(name);
    if (!path || !*path) return NULL;
    int fd = open(path,O_WRONLY|O_APPEND|O_CREAT|O_CLOEXEC|O_NOFOLLOW|O_NONBLOCK,0600);
    struct stat st;
    if (fd < 0 || fstat(fd,&st) || !S_ISREG(st.st_mode)) {
        if (fd>=0) close(fd);
        fprintf(stderr,"Bless: %s must name a writable regular file.\n",name);
        return NULL;
    }
    FILE *f = fdopen(fd,"a");
    if (!f) close(fd);
    return f;
}
static bool bootstrap(struct engine *e) {
    e->rt = JS_NewRuntime();
    if (!e->rt) return false;
    JS_SetMemoryLimit(e->rt,192*1024*1024);
    JS_SetMaxStackSize(e->rt,2*1024*1024);
    JS_SetCanBlock(e->rt,false);
    JS_SetInterruptHandler(e->rt,interrupt,e);
    e->deadline = monotonic_ms()+10000;
    e->ctx = JS_NewContext(e->rt);
    JSContext *ctx = e->ctx;
    if (!ctx) return false;
    JS_SetContextOpaque(ctx,e);
    e->trace = output_file("BLESS_TRACE_FILE");
    e->metrics = output_file("BLESS_METRICS_FILE");
    JSValue global = JS_GetGlobalObject(ctx), obj = JS_NewObject(ctx);
    JS_SetPropertyStr(ctx,obj,"pid",JS_NewInt32(ctx,getpid()));
    JS_SetPropertyStr(ctx,obj,"platform",JS_NewString(ctx,
#ifdef __APPLE__
        "darwin"
#else
        "linux"
#endif
    ));
    JS_SetPropertyStr(ctx,obj,"arch",JS_NewString(ctx,
#ifdef __aarch64__
        "arm64"
#else
        "x64"
#endif
    ));
    register_function(ctx,obj,"cwd",cwd,0);
    JS_SetPropertyStr(ctx,obj,"tracing",JS_NewBool(ctx,!!e->trace));
    register_function(ctx,obj,"now",now,0);
    register_function(ctx,obj,"executing",executing,1);
    register_shared_cache(ctx,obj);
    register_function(ctx,obj,"env",env,1);
    register_function(ctx,obj,"mkdir",directory,2);
    register_function(ctx,obj,"log",log_message,1);
    register_function(ctx,obj,"encode",encode,1);
    register_function(ctx,obj,"decode",decode,1);
    register_function(ctx,obj,"random",random_bytes,1);
    register_function(ctx,obj,"timer",schedule,2);
    register_function(ctx,obj,"cancelTimer",cancel_timer,1);
    register_responses(ctx,obj);
    register_database(ctx,obj);
    register_fetch(ctx,obj);
    JS_SetPropertyStr(ctx,global,"__blessNative",obj);
    struct item source = item_at(PROGRAM);
    JSValue result = JS_Eval(ctx,(const char *)source.data,source.size,"app.js",JS_EVAL_TYPE_GLOBAL);
    end_db_turn(e);
    if (JS_IsException(result)) {
        report_error(ctx,"embedded application initialization");
        JS_FreeValue(ctx,global);
        return false;
    }
    JS_FreeValue(ctx,result);
    e->dispatch = JS_GetPropertyStr(ctx,global,"__blessDispatch");
    e->cancel = JS_GetPropertyStr(ctx,global,"__blessCancel");
    e->shared_event = JS_GetPropertyStr(ctx,global,"__blessCacheEvent");
    JS_FreeValue(ctx,global);
    return JS_IsFunction(ctx,e->dispatch) && JS_IsFunction(ctx,e->cancel) &&
        (pool_size()==1 || JS_IsFunction(ctx,e->shared_event));
}
static void sample(struct engine *e) {
    JSMemoryUsage usage;
    JS_ComputeMemoryUsage(e->rt,&usage);
    int n=0;
    for (int i=0;i<MAX_FETCH;i++) if (e->fetch[i]) n++;
    size_t peak;
    int stop_pending;
    size_t queued=queue_size(&peak,&stop_pending);
    fprintf(e->metrics,"{\"time\":%lld,\"worker\":%d,\"heap\":%lld,\"allocated\":%lld,\"active\":%zu,\"queue\":%zu,\"queuePeak\":%zu,\"stopPending\":%d,\"timers\":%zu,\"fetches\":%d,\"served\":%llu,\"aborted\":%llu,\"errors\":%llu,"
        "\"faults\":%llu,\"timeouts\":%llu,\"dbBusy\":%llu,\"dbErrors\":%llu,\"dbRetries\":%llu,"
        "\"dbRollbacks\":%llu,\"droppedEvents\":%llu,\"uploadBytes\":%llu,\"inputBytes\":%llu,"
        "\"responseBytes\":%llu,\"capacityRefusals\":%llu,\"dbPrepares\":%llu,\"dbReuses\":%llu}\n",
        (long long)time(NULL),e->index,(long long)usage.memory_used_size,(long long)usage.malloc_size,
        e->pending,queued,peak,stop_pending,e->timers,n,(unsigned long long)e->served,
        (unsigned long long)e->aborted,(unsigned long long)e->errors,
        (unsigned long long)e->faults,(unsigned long long)e->timeouts,(unsigned long long)e->db_busy,
        (unsigned long long)e->db_errors,(unsigned long long)e->db_retries,
        (unsigned long long)e->db_rollbacks,(unsigned long long)lost_events(),
        (unsigned long long)reserved_bytes(UPLOADS),(unsigned long long)reserved_bytes(INPUTS),
        (unsigned long long)reserved_bytes(RESPONSES),(unsigned long long)refused_reservations(),
        (unsigned long long)e->db_prepares,(unsigned long long)e->db_reuses);
    fflush(e->metrics);
    e->sample_at = monotonic_ms()+5000;
}
static void loop(struct engine *e, int fd) {
    while (!stopping()) {
        double now_ms = monotonic_ms();
        if (e->metrics && now_ms>=e->sample_at) sample(e);
        double until = e->metrics ? e->sample_at : INFINITY;
        if (e->first && e->first->due<until) until=e->first->due;
        if (JS_IsJobPending(e->rt)) until=now_ms;
        int timeout = !isfinite(until) ? -1 : until<=now_ms ? 0 : (int)ceil(fmin(until-now_ms,2147483647));
        fetch_wait(e,fd,timeout);
        begin_turn(e);
        fetch_tick(e);
        drain_jobs(e);
        for (int i=0; i<64 && !stopping() && e->first && e->first->due <= monotonic_ms(); ++i) {
            begin_turn(e);
            pop_timer(e,&e->first,true);
            drain_jobs(e);
        }
        for (int i=0; i<64 && !stopping(); ++i) {
            struct message *m = next_message();
            if (!m) break;
            begin_turn(e);
            if (m->kind == SUBMIT) submit_request(e,m);
            else if (m->kind == DRAIN) acknowledge(e,m->key);
            else if (m->kind == CANCEL) cancel_request(e,m->key);
            else if (m->kind == SHARED_READY || m->kind == SHARED_CANCEL) {
                JSValue args[]={ JS_NewInt64(e->ctx,m->key), JS_NewBool(e->ctx,m->kind==SHARED_CANCEL) };
                invoke(e,e->shared_event,2,args);
            }
            destroy_message(m);
            drain_jobs(e);
        }
    }
    if (e->metrics) sample(e);
}
void run_worker(struct engine *e, int incoming) {
    e->dispatch = JS_UNDEFINED; e->cancel = JS_UNDEFINED; e->shared_event = JS_UNDEFINED;
    bool ok = bootstrap(e);
    worker_ready(ok ? 1 : -1);
    if (ok) loop(e,incoming);
    while (e->requests) cancel_request(e,e->requests->key);
    while (e->first) pop_timer(e,&e->first,false);
    fetch_close(e);
    for (int i=0;i<MAX_DATABASES;i++) if (e->db[i]) {
        forget_statements(e,e->db[i]);
        sqlite3_close_v2(e->db[i]);
    }
    if (e->ctx) {
        JS_FreeValue(e->ctx,e->dispatch); JS_FreeValue(e->ctx,e->cancel);
        JS_FreeValue(e->ctx,e->shared_event);
        JS_FreeContext(e->ctx);
    }
    if (e->rt) JS_FreeRuntime(e->rt);
    if (e->trace) fclose(e->trace);
    if (e->metrics) fclose(e->metrics);
}
