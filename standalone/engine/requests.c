#include "engine.h"
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <time.h>
#include <zlib.h>

static struct request *by_key(struct engine *e, uint64_t key) {
    for (struct request *r=e->requests;r;r=r->next) if (r->key==key) return r;
    return NULL;
}
static struct request *lookup(JSContext *ctx, JSValueConst value) {
    int64_t id;
    if (!JS_IsNumber(value) || JS_ToInt64(ctx,&id,value)) return NULL;
    struct engine *e = JS_GetContextOpaque(ctx);
    for (struct request *r=e->requests;r;r=r->next) if (r->id == id) return r;
    return NULL;
}
static void remove_request(struct engine *e, struct request *r) {
    struct request **p=&e->requests;
    while (*p && *p!=r) p=&(*p)->next;
    if (!*p) return;
    *p=r->next;
    JS_FreeValue(e->ctx,r->ack);
    bless_unreserve(INPUTS,r->input_charge);
    free(r->header.data);
    free(r); --e->pending;
}
static void finish(JSContext *ctx, struct request *r, int kind, struct buffer *bytes) {
    struct engine *e = JS_GetContextOpaque(ctx);
    if (e->trace && r->trace_kind[0]) {
        fprintf(e->trace,"{\"requestId\":\"%llu\",\"worker\":%d,\"at\":%lld,\"payload\":%u,\"route\":\"%s\",\"method\":\"%s\",\"kind\":\"%s\",\"status\":%d,"
            "\"cache\":\"%s\",\"routing\":%.4f,\"ingress\":%.4f,\"handler\":%.4f,\"modules\":%.4f,\"load\":%.4f,\"render\":%.4f}\n",
            (unsigned long long)r->request_id,e->index,(long long)time(NULL),bless_checksum(),r->route,r->method,r->trace_kind,r->status,r->cache_decision,r->route_ms,r->dispatched_at-r->queued_at,
            r->handler_ms,r->setup_ms,r->load_ms,r->render_ms);
        fflush(e->trace);
    }
    ++e->served;
    if (kind==DROP) ++e->errors;
    reply(r->key,kind,bytes,r->status);
    remove_request(e,r);
}
static void resolve_ack(struct engine *e, JSValue fn, bool ok) {
    if (JS_IsFunction(e->ctx,fn)) {
        JSValue args[] = {JS_NewBool(e->ctx,ok)};
        invoke(e,fn,1,args);
    }
    JS_FreeValue(e->ctx,fn);
}
void cancel_request(struct engine *e, uint64_t key) {
    struct request *r = by_key(e,key);
    if (!r) return;
    ++e->aborted;
    JSValue args[]={JS_NewInt64(e->ctx,r->id)};
    JSValue ack = r->ack;
    r->ack=JS_UNDEFINED;
    remove_request(e,r);
    invoke(e,e->cancel,1,args);
    resolve_ack(e,ack,false);
}
void acknowledge(struct engine *e, uint64_t key) {
    struct request *r = by_key(e,key);
    if (!r) return;
    JSValue ack=r->ack;
    r->ack=JS_UNDEFINED;
    resolve_ack(e,ack,true);
}
// The Blood parser has already validated and selected this request. Decode
// its canonical header block only to construct the application's Web Request.
static JSValue request_headers(JSContext *ctx, char *at, struct request *r) {
    JSValue pairs = JS_NewArray(ctx);
    uint32_t i=0;
    while (at && *at) {
        char *stop=strstr(at,"\r\n");
        if (!stop) break;
        *stop=0;
        char *colon=strchr(at,':');
        if (!colon) break;
        *colon++=0;
        colon+=strspn(colon," \t");
        if (!strcasecmp(at,"x-bless-route")) {
            snprintf(r->route,sizeof r->route,"%s",colon);
        } else if (!strcasecmp(at,"connection")) r->close=true;
        else if (!strcasecmp(at,"x-bless-gzip")) r->gzip=true;
        else if (!strcasecmp(at,"x-bless-legacy")) r->legacy=true;
        else {
            JSValue pair=JS_NewArray(ctx);
            JS_SetPropertyUint32(ctx,pair,0,JS_NewString(ctx,at));
            JS_SetPropertyUint32(ctx,pair,1,JS_NewString(ctx,colon));
            JS_SetPropertyUint32(ctx,pairs,i++,pair);
        }
        at=stop+2;
    }
    return pairs;
}
void submit_request(struct engine *e, struct message *m) {
    JSContext *ctx=e->ctx;
    if (e->pending >= MAX_PENDING || monotonic_ms()-m->start>9000) {
        struct buffer busy={0};
        format(&busy,"HTTP/1.1 503 Service Unavailable\r\nX-Bless-Engine: standalone\r\n"
            "X-Vessel-Request-Id: %llu\r\nRetry-After: 1\r\nCache-Control: no-store\r\n"
            "Content-Length: 0\r\nConnection: close\r\n\r\n",(unsigned long long)m->request_id);
        reply(m->key,CLOSING,&busy,503);
        return;
    }
    char *method=(char *)m->bytes.data;
    char *target=strchr(method,' ');
    char *version=target ? strchr(target+1,' ') : NULL;
    char *fields=version ? strstr(version,"\r\n") : NULL;
    if (!fields) { reply(m->key,DROP,NULL,0); return; }
    *target++=0; *version=0;
    struct request *r=calloc(1,sizeof *r);
    if (!r) { reply(m->key,DROP,NULL,0); return; }
    r->dispatched_at=monotonic_ms(); r->queued_at=m->start; r->route_ms=m->route_ns/1e6;
    r->key=m->key; r->request_id=m->request_id; r->id=++e->serial; r->ack=JS_UNDEFINED;
    r->head=!strcmp(method,"HEAD");
    if (strlen(method)<=16 && strspn(method,"ABCDEFGHIJKLMNOPQRSTUVWXYZ")==strlen(method))
        memcpy(r->method,method,strlen(method));
    JSValue pairs=request_headers(ctx,fields+2,r);
    r->input_charge=m->input_charge; m->input_charge=0;
    r->next=e->requests; e->requests=r; ++e->pending;
    JSValue args[]={ JS_NewInt64(ctx,r->id),JS_NewString(ctx,r->route),JS_NewString(ctx,method),
        JS_NewString(ctx,target),pairs,JS_NewUint8ArrayCopy(ctx,m->bytes.data+m->head_len+1,m->bytes.size-m->head_len-1) };
    invoke(e,e->dispatch,6,args);
}

static const char *reason(int code) {
    switch(code) {
        case 200: return "OK";
        case 201: return "Created";
        case 202: return "Accepted";
        case 204: return "No Content";
        case 301: return "Moved Permanently";
        case 302: return "Found";
        case 303: return "See Other";
        case 304: return "Not Modified";
        case 307: return "Temporary Redirect";
        case 308: return "Permanent Redirect";
        case 400: return "Bad Request";
        case 401: return "Unauthorized";
        case 403: return "Forbidden";
        case 404: return "Not Found";
        case 405: return "Method Not Allowed";
        case 409: return "Conflict";
        case 413: return "Content Too Large";
        case 422: return "Unprocessable Content";
        case 500: return "Internal Server Error";
        case 503: return "Service Unavailable";
        case 504: return "Gateway Timeout";
        default: return "";
    }
}
static bool begin(JSContext *ctx, struct request *r, struct buffer *b, int code, JSValueConst pairs) {
    r->status=code;
    return code>=200 && code<=599 &&
        format(b,"HTTP/1.1 %d %s\r\nX-Bless-Engine: standalone\r\nX-Content-Type-Options: nosniff\r\n",code,reason(code)) &&
        format(b,"X-Vessel-Request-Id: %llu\r\n",(unsigned long long)r->request_id) &&
        (!r->close || put(b,"Connection: close\r\n")) && headers(ctx,b,pairs,false);
}
static uint8_t *compress_text(const uint8_t *input, size_t *n) {
    z_stream z={0};
    if (*n > MAX_BYTES || deflateInit2(&z,4,Z_DEFLATED,15+16,8,Z_DEFAULT_STRATEGY)!=Z_OK) return NULL;
    size_t cap=deflateBound(&z,(uLong)*n);
    uint8_t *dest=malloc(cap);
    z.next_out=dest; z.avail_out=(uInt)cap;
    z.next_in=(Bytef *)input; z.avail_in=(uInt)*n;
    if (dest && deflate(&z,Z_FINISH)==Z_STREAM_END && z.total_out<*n) *n=z.total_out;
    else { free(dest); dest=NULL; }
    deflateEnd(&z);
    return dest;
}
static JSValue invalid_response(JSContext *ctx, struct buffer *b) {
    free(b->data); *b=(struct buffer){0};
    if (JS_HasException(ctx)) return JS_EXCEPTION;
    return JS_ThrowRangeError(ctx,"Invalid or oversized response");
}
// A synchronous transaction left open by a handler cannot be shared with
// the next turn. Roll it back and fail this response before headers go out.
static bool incomplete(JSContext *ctx,struct request *r,int status) {
    struct engine *e=JS_GetContextOpaque(ctx);
    if (!e->db_transactions && !r->unfinished) return false;
    end_db_turn(e);
    if (!r->unfinished || (status>=500 && r->reported)) return false;
    JS_ThrowPlainError(ctx,"Unfinished synchronous SQLite transaction");
    return true;
}
static NATIVE(respond) {
    REQUIRE(4);
    struct request *r=lookup(ctx,argv[0]);
    if (!r) return JS_UNDEFINED;
    struct buffer b={0};
    int32_t code;
    if (JS_ToInt32(ctx,&code,argv[1]) || incomplete(ctx,r,code)) return JS_EXCEPTION;
    if (!begin(ctx,r,&b,code,argv[2])) return invalid_response(ctx,&b);
    bool empty=code==204 || code==304 || code==205;
    size_t n=0;
    const uint8_t *data=NULL;
    const char *text=NULL;
    if (!empty && !JS_IsNull(argv[3]) && !JS_IsUndefined(argv[3])) {
        if (JS_IsString(argv[3])) {
            text=JS_ToCStringLen(ctx,&n,argv[3]);
            data=(const uint8_t *)text;
        } else data=JS_GetUint8Array(ctx,&n,argv[3]);
        if (!data && JS_HasException(ctx)) return invalid_response(ctx,&b);
    }
    uint8_t *compressed=NULL;
    if (text && n>=1024 && r->gzip && !strcasestr((char *)b.data,"\r\ncontent-encoding:"))
        compressed=compress_text(data,&n);
    bool ok = (!compressed || put(&b,"Content-Encoding: gzip\r\nVary: Accept-Encoding\r\n")) &&
        (code==204 || code==304 || format(&b,"Content-Length: %zu\r\n",n)) &&
        put(&b,"\r\n") && (r->head || append(&b,compressed ? compressed : data,n));
    free(compressed);
    JS_FreeCString(ctx,text);
    if (!ok) return invalid_response(ctx,&b);
    finish(ctx,r,DONE,&b);
    return JS_UNDEFINED;
}
static NATIVE(start_stream) {
    REQUIRE(3);
    struct request *r=lookup(ctx,argv[0]);
    if (!r) return JS_UNDEFINED;
    int32_t code;
    if (JS_ToInt32(ctx,&code,argv[1]) || incomplete(ctx,r,code)) return JS_EXCEPTION;
    if (r->streaming || !begin(ctx,r,&r->header,code,argv[2]) ||
        !put(&r->header,r->legacy ? "\r\n" : "Transfer-Encoding: chunked\r\n\r\n")) return invalid_response(ctx,&r->header);
    r->streaming=true;
    return JS_UNDEFINED;
}
static NATIVE(write_chunk) {
    REQUIRE(3);
    struct request *r=lookup(ctx,argv[0]);
    if (!r) {
        resolve_ack(JS_GetContextOpaque(ctx),JS_DupValue(ctx,argv[2]),false);
        return JS_UNDEFINED;
    }
    size_t n=0;
    const uint8_t *data=JS_GetUint8Array(ctx,&n,argv[1]);
    if (!r->streaming || !JS_IsUndefined(r->ack) || !n || !data || !JS_IsFunction(ctx,argv[2]) ||
        (!r->legacy && !format(&r->header,"%zx\r\n",n)) || !append(&r->header,data,n) ||
        (!r->legacy && !put(&r->header,"\r\n")))
        return invalid_response(ctx,&r->header);
    r->ack=JS_DupValue(ctx,argv[2]);
    reply(r->key,PIECE,&r->header,r->status);
    return JS_UNDEFINED;
}
static NATIVE(end_stream) {
    REQUIRE(1);
    struct request *r=lookup(ctx,argv[0]);
    if (r) {
        if (!r->legacy && !put(&r->header,"0\r\n\r\n")) return invalid_response(ctx,&r->header);
        finish(ctx,r,DONE,&r->header);
    }
    return JS_UNDEFINED;
}
static NATIVE(fail_stream) {
    REQUIRE(1);
    struct request *r=lookup(ctx,argv[0]);
    if (r) finish(ctx,r,DROP,NULL);
    return JS_UNDEFINED;
}
static NATIVE(issue) {
    REQUIRE(5);
    struct request *r=lookup(ctx,argv[0]);
    if (!r) return JS_UNDEFINED;
    int32_t phase,cause,code,operation;
    if (JS_ToInt32(ctx,&phase,argv[1]) || JS_ToInt32(ctx,&cause,argv[2]) ||
        JS_ToInt32(ctx,&code,argv[3]) || JS_ToInt32(ctx,&operation,argv[4])) return JS_EXCEPTION;
    report_fault(JS_GetContextOpaque(ctx),r,phase,cause,code,operation);
    return JS_UNDEFINED;
}
static NATIVE(trace_request) {
    REQUIRE(7);
    struct engine *e=JS_GetContextOpaque(ctx);
    struct request *r=lookup(ctx,argv[0]);
    if (!e->trace || !r) return JS_UNDEFINED;
    double setup,load,render;
    int32_t code;
    if (JS_ToInt32(ctx,&code,argv[2]) || JS_ToFloat64(ctx,&setup,argv[3]) ||
        JS_ToFloat64(ctx,&load,argv[4]) || JS_ToFloat64(ctx,&render,argv[5])) return JS_EXCEPTION;
    const char *kind=JS_ToCString(ctx,argv[1]), *cache=JS_ToCString(ctx,argv[6]);
    if (kind && cache && strspn(kind,"abcdefghijklmnopqrstuvwxyz")==strlen(kind) &&
        strspn(cache,"abcdefghijklmnopqrstuvwxyz")==strlen(cache) && strlen(kind)<=8 && strlen(cache)<=16 &&
        isfinite(setup) && isfinite(load) && isfinite(render)) {
        // Stage timings until response headers and body have passed the
        // transport checks. A rejected response can still turn into a 500.
        if (code>=200 && code<=599) {
            strcpy(r->trace_kind,kind);
            strcpy(r->cache_decision,cache);
            r->handler_ms=monotonic_ms()-r->dispatched_at;
            r->setup_ms=setup; r->load_ms=load; r->render_ms=render;
        }
    }
    JS_FreeCString(ctx,kind); JS_FreeCString(ctx,cache);
    return JS_UNDEFINED;
}
void register_responses(JSContext *ctx, JSValue obj) {
    register_function(ctx,obj,"respond",respond,4);
    register_function(ctx,obj,"start",start_stream,3);
    register_function(ctx,obj,"write",write_chunk,3);
    register_function(ctx,obj,"end",end_stream,1);
    register_function(ctx,obj,"fail",fail_stream,1);
    register_function(ctx,obj,"trace",trace_request,7);
    register_function(ctx,obj,"issue",issue,5);
}
