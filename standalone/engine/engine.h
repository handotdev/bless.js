#pragma once
#include "payload.h"
#include <quickjs.h>
#include <sqlite3.h>
#include <stdbool.h>
#include <stdatomic.h>
#include <stdio.h>
#include <poll.h>

#define NATIVE(name) JSValue name(JSContext *ctx, JSValueConst self __attribute__((unused)), int argc __attribute__((unused)), JSValueConst *argv)
#define REQUIRE(n) do { if (argc < (n)) return JS_ThrowTypeError(ctx,"Missing native argument"); } while (0)
#define MAX_DATABASES 32
#define MAX_STATEMENTS 16
#define MAX_FETCH 64
#define MAX_PENDING 256
#define MAX_BYTES (16u*1024*1024)
#define MAX_HEADERS 65536

struct buffer { uint8_t *data; size_t size, capacity; };
bool append(struct buffer *b, const void *data, size_t size);
bool put(struct buffer *b, const char *s);
bool format(struct buffer *b, const char *fmt, ...) __attribute__((format(printf,2,3)));
bool headers(JSContext *ctx, struct buffer *b, JSValueConst pairs, bool outbound);
double monotonic_ms(void);

struct message {
    struct message *next;
    int kind, status;
    uint64_t key, route_ns, request_id;
    double start;
    size_t head_len, input_charge;
    struct buffer bytes;
};
enum { SUBMIT, CANCEL, DRAIN, STOP, SHARED_READY, SHARED_CANCEL };
enum { DROP, DONE, PIECE, CLOSING };
struct request {
    struct request *next;
    size_t input_charge;
    uint64_t key, request_id;
    int64_t id;
    int status;
    bool head, close, gzip, legacy, streaming, unfinished, reported;
    JSValue ack;
    struct buffer header;
    double route_ms, queued_at, dispatched_at;
    double handler_ms, setup_ms, load_ms, render_ms;
    char trace_kind[9], cache_decision[17];
    char route[129], method[17];
};
struct timer {
    struct timer *next;
    int64_t id, owner;
    double due;
    JSValue fn;
};
struct client;
struct engine {
    int index;
    JSRuntime *rt;
    JSContext *ctx;
    JSValue dispatch, cancel, shared_event;
    int64_t serial, executing, db_owner;
    size_t pending, timers;
    bool interrupted;
    uint32_t db_transactions;
    double deadline, cpu_deadline, wall_deadline;
    struct timer *first;
    struct request *requests;
    struct client *fetch[MAX_FETCH];
    void *multi;
    size_t fetch_bytes;
    bool fetch_ready;
    sqlite3 *db[MAX_DATABASES];
    int db_timeout[MAX_DATABASES];
    bool db_manual_timeout[MAX_DATABASES];
    sqlite3_stmt *statements[MAX_STATEMENTS];
    unsigned next_statement;
    uint64_t db_prepares, db_reuses;
    uint64_t db_busy, db_errors, db_retries, db_rollbacks;
    FILE *trace, *metrics;
    double sample_at;
    double last_fault;
    unsigned fault_burst;
    uint64_t served, aborted, errors, faults, timeouts;
};

void register_function(JSContext *ctx, JSValue obj, const char *name, JSCFunction *fn, int n);
void register_responses(JSContext *ctx, JSValue obj);
void register_shared_cache(JSContext *ctx, JSValue obj);
void wake_worker(size_t index, int kind, uint64_t key);
void close_shared_cache(void);
int pool_size(void);
void register_database(JSContext *ctx, JSValue obj);
void end_db_turn(struct engine *e);
void forget_statements(struct engine *e, sqlite3 *db);
void register_fetch(JSContext *ctx, JSValue obj);
void fetch_wait(struct engine *e, int fd, int timeout);
void fetch_tick(struct engine *e);
void fetch_shutdown(void);
void fetch_close(struct engine *e);
void invoke(struct engine *e, JSValue fn, int n, JSValue *args);
void drain_jobs(struct engine *e);
void submit_request(struct engine *e, struct message *msg);
void cancel_request(struct engine *e, uint64_t key);
void acknowledge(struct engine *e, uint64_t key);
void reply(uint64_t key, int kind, struct buffer *bytes, int status);
bool start_events(void);
void stop_events(void);
uint64_t lost_events(void);
enum { UPLOADS, INPUTS, RESPONSES, POOLS };
int32_t bless_reserve(uint64_t pool, uint64_t bytes);
void bless_unreserve(uint64_t pool, uint64_t bytes);
uint64_t reserved_bytes(unsigned pool);
uint64_t refused_reservations(void);
FILE *output_file(const char *name);
void report_fault(struct engine *e, struct request *r, int phase, int cause, int code, int operation);
bool expired(struct engine *e);
void run_worker(struct engine *e, int incoming);
void worker_ready(int status);
struct message *next_message(void);
void destroy_message(struct message *msg);
bool stopping(void);
size_t queue_size(size_t *peak, int *stop_pending);
