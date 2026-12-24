// Request strings point into the canonical buffer owned by the queue.
// V8 must copy all arguments that cross the callback boundary.
#ifdef __cplusplus
extern "C" {
#endif
struct vessel_field { const char *name,*value; };
#define VESSEL_MAX_FIELDS 130
#define VESSEL_CONTINUATIONS 1
int64_t vessel_context(JSContext *);
void vessel_after_turn(JSContext *, void (*)(void *), void *);
JSValue vessel_timer_call(JSContext *, JSValue, int64_t);
int vessel_dispatch(JSContext *, JSValue, int64_t, const char *, const char *, const char *,
                    const struct vessel_field *, size_t, const uint8_t *, size_t);
#ifdef __cplusplus
}
#endif
