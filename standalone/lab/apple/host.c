// Identical CPU window around each native main. Capture the process's
// threads together, including any background GC or compilation work.
// Reuse the exact QuickJS driver used for the V8 comparison.
#define main evaluate_trial
#if USE_JSC
#include "jsc.c"
#else
#include "../../bench/engine.c"
#endif
#undef main

static double ms(const struct timespec *v) {
    return v->tv_sec*1000.0 + v->tv_nsec/1000000.0;
}

int main(void) {
    struct timespec start, finish;
    if (clock_gettime(CLOCK_PROCESS_CPUTIME_ID, &start)) return 15;
    int status = evaluate_trial();
    if (status) return status;
    if (clock_gettime(CLOCK_PROCESS_CPUTIME_ID, &finish)) return 16;
    if (fprintf(stderr, "%.6f\n", ms(&finish)-ms(&start))<0) return 17;
    return 0;
}
