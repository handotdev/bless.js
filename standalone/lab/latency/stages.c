// Linux arm64 diagnostic build, one worker only. The two threads write
// disjoint preallocated buffers. No logs or files in the timed path.
// Both use the existing monotonic clock. Each event is four uint64 values.
#define VSL_TRACE_LIMIT 65536
struct stage_vector {
    uint64_t values[VSL_TRACE_LIMIT][4];
    size_t used;
};
static struct stage_vector *from_worker, *from_listener;
static uint64_t taken_at;
static uint64_t vsl_ns(double ms) { return (uint64_t)(ms*1000000.0+0.5); }

static void stages_start(uint64_t count) {
    if (count!=1 || !getenv("VESSEL_STAGE_FILE")) return;
    from_worker=allocate(sizeof *from_worker);
    from_listener=allocate(sizeof *from_listener);
}
// Called only by the worker after taking an application message.
static void stages_in(struct message *m) {
    if (!from_worker || !m || m->kind!=SUBMIT) return;
    uint64_t at=vsl_ns(monotonic_ms());
    size_t i=from_worker->used++;
    if (i>=VSL_TRACE_LIMIT) return;
    uint64_t *p=from_worker->values[i];
    p[0]=m->key;
    p[1]=m->route_ns;
    p[2]=vsl_ns(m->start);
    p[3]=at;
}
// Called only by Blood's event loop, after a successful full write.
static void stages_out(struct message *m) {
    if (!from_listener) return;
    uint64_t at=vsl_ns(monotonic_ms());
    size_t i=from_listener->used++;
    if (i>=VSL_TRACE_LIMIT) return;
    uint64_t *p=from_listener->values[i];
    p[0]=m->key;
    p[1]=vsl_ns(m->start);
    p[2]=taken_at;
    p[3]=at;
}
// Only after all workers have joined. The consumer requires both vectors,
// the expected length and chronological observations for each connection.
static void stages_stop(void) {
    if (!from_worker) return;
    size_t n=from_worker->used;
    if (n==from_listener->used && n<=VSL_TRACE_LIMIT) {
        FILE *out=fopen(getenv("VESSEL_STAGE_FILE"),"wbx");
        if (out) {
            fwrite(from_worker->values,sizeof from_worker->values[0],n,out);
            fwrite(from_listener->values,sizeof from_listener->values[0],n,out);
            fclose(out);
        }
    }
    free(from_worker); free(from_listener);
    from_worker=NULL; from_listener=NULL;
}
