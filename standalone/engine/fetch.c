// Each worker owns one lazy libcurl multi handle. It waits on sockets and
// its mailbox together, without any VM callbacks from a resolver thread.
#include "engine.h"
#include <curl/curl.h>
#include <errno.h>
#include <limits.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>

#ifdef __APPLE__
#define SYSTEM_CA "/etc/ssl/cert.pem"
#else
#define SYSTEM_CA "/etc/ssl/certs/ca-certificates.crt"
#endif
#define FETCH_BUDGET (64u*1024*1024)

struct client {
    int64_t id;
    CURL *handle;
    struct curl_slist *fields;
    struct buffer headers, body;
    size_t uploaded, lines;
    bool attached;
    struct engine *engine;
    JSValue callback;
};

static pthread_mutex_t init_lock=PTHREAD_MUTEX_INITIALIZER;
static bool initialized;
static bool setup(struct engine *e) {
    if (e->multi) return true;
    pthread_mutex_lock(&init_lock);
    if (!initialized) initialized=curl_global_init(CURL_GLOBAL_DEFAULT)==CURLE_OK;
    bool ready=initialized;
    pthread_mutex_unlock(&init_lock);
    if (!ready || !(e->multi=curl_multi_init())) return false;
    curl_multi_setopt(e->multi,CURLMOPT_MAX_TOTAL_CONNECTIONS,(long)MAX_FETCH);
    curl_multi_setopt(e->multi,CURLMOPT_MAXCONNECTS,8L);
    return true;
}
void fetch_shutdown(void) {
    if (initialized) curl_global_cleanup();
    initialized=false;
}
static void drop(struct engine *e, int index) {
    struct client *c=e->fetch[index];
    e->fetch[index]=NULL;
    if (c->attached) curl_multi_remove_handle(e->multi,c->handle);
    curl_easy_cleanup(c->handle);
    curl_slist_free_all(c->fields);
    JS_FreeValue(e->ctx,c->callback);
    e->fetch_bytes-=c->uploaded+c->body.size+c->headers.size;
    free(c->headers.data); free(c->body.data); free(c);
}
void fetch_close(struct engine *e) {
    for (int i=0;i<MAX_FETCH;++i) if (e->fetch[i]) drop(e,i);
    if (e->multi) curl_multi_cleanup(e->multi);
    e->multi=NULL;
}
static size_t receive_header(char *data, size_t size, size_t count, void *opaque) {
    struct client *c=opaque;
    size_t n=size*count;
    if (n>=5 && !memcmp(data,"HTTP/",5)) {
        c->engine->fetch_bytes-=c->headers.size;
        c->headers.size=0; c->lines=0;
        return n;
    }
    if (n<2 || data[n-1]!='\n' || memchr(data,0,n)) return 0;
    if (data[0]=='\r') return n;
    if (n>MAX_HEADERS-c->headers.size || n>FETCH_BUDGET-c->engine->fetch_bytes ||
        ++c->lines>256 || !memchr(data,':',n) || !append(&c->headers,data,n)) return 0;
    c->engine->fetch_bytes+=n;
    return n;
}
static size_t receive_body(char *data, size_t size, size_t count, void *opaque) {
    struct client *c=opaque;
    size_t n=size*count;
    if (n>FETCH_BUDGET-c->engine->fetch_bytes || !append(&c->body,data,n)) return 0;
    c->engine->fetch_bytes+=n;
    return n;
}
static bool field(struct client *c, const char *line) {
    struct curl_slist *list=curl_slist_append(c->fields,line);
    if (list) c->fields=list;
    return list!=NULL;
}
static bool outgoing_headers(JSContext *ctx, struct client *c, JSValueConst pairs) {
    struct buffer b={0};
    bool ok=headers(ctx,&b,pairs,true);
    char *p=(char *)b.data;
    while (ok && p && *p) {
        char *end=strstr(p,"\r\n");
        if (!end) { ok=false; break; }
        *end=0;
        // libcurl uses a trailing semicolon to encode an explicitly empty value.
        if (end-p>=2 && end[-1]==' ' && end[-2]==':') { end[-2]=';'; end[-1]=0; }
        ok=field(c,p);
        p=end+2;
    }
    free(b.data);
    return ok && field(c,"Expect:") && field(c,"Accept-Encoding: identity");
}

#define SET(option,value) do { if (curl_easy_setopt(h,option,value)!=CURLE_OK) return false; } while(0)
static bool configure(struct client *c, JSContext *ctx, const char *url, const char *method,
                      JSValueConst pairs, JSValueConst body) {
    bool secure=!strncmp(url,"https://",8);
    if (!secure) {
        if (strncmp(url,"http://",7)) return false;
        if ((strncmp(url+7,"127.0.0.1",9) && strncmp(url+7,"localhost",9)) ||
            (url[16]!='/' && url[16]!=':')) return false;
    }
    if (strlen(url)>16384 || !*method || strlen(method)>32 ||
        strspn(method,"ABCDEFGHIJKLMNOPQRSTUVWXYZ-")!=strlen(method)) return false;
    CURL *h=c->handle=curl_easy_init();
    if (!h || !outgoing_headers(ctx,c,pairs)) return false;
    SET(CURLOPT_URL,url);
    SET(CURLOPT_PROTOCOLS_STR,"http,https");
    SET(CURLOPT_DISALLOW_USERNAME_IN_URL,1L);
    SET(CURLOPT_FOLLOWLOCATION,0L);
    SET(CURLOPT_HTTP_VERSION,(long)CURL_HTTP_VERSION_1_1);
    SET(CURLOPT_NOSIGNAL,1L);
    SET(CURLOPT_TIMEOUT_MS,8000L);
    SET(CURLOPT_CONNECTTIMEOUT_MS,4000L);
    SET(CURLOPT_MAXFILESIZE_LARGE,(curl_off_t)MAX_BYTES);
    if (secure) {
        const char *ca=getenv("BLESS_CA_FILE");
        SET(CURLOPT_CAINFO,ca && *ca ? ca : SYSTEM_CA);
        SET(CURLOPT_SSL_VERIFYPEER,1L);
        SET(CURLOPT_SSL_VERIFYHOST,2L);
    }
    if (strcmp(method,"HEAD")==0) SET(CURLOPT_NOBODY,1L);
    if (!JS_IsNull(body) && !JS_IsUndefined(body)) {
        size_t n=0;
        uint8_t *data=JS_GetUint8Array(ctx,&n,body);
        if ((!data && JS_HasException(ctx)) || n>MAX_BYTES || n>FETCH_BUDGET-c->engine->fetch_bytes) return false;
        SET(CURLOPT_POSTFIELDSIZE_LARGE,(curl_off_t)n);
        SET(CURLOPT_COPYPOSTFIELDS,data?(char *)data:"");
        c->uploaded=n;
        c->engine->fetch_bytes+=n;
    }
    SET(CURLOPT_CUSTOMREQUEST,method);
    SET(CURLOPT_HTTPHEADER,c->fields);
    SET(CURLOPT_HEADERFUNCTION,receive_header);
    SET(CURLOPT_HEADERDATA,c);
    SET(CURLOPT_WRITEFUNCTION,receive_body);
    SET(CURLOPT_WRITEDATA,c);
    c->attached=curl_multi_add_handle(c->engine->multi,h)==CURLM_OK;
    c->engine->fetch_ready=true;
    return c->attached;
}
static NATIVE(start_fetch) {
    REQUIRE(5);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=0;
    while (index<MAX_FETCH && e->fetch[index]) ++index;
    if (index==MAX_FETCH) return JS_ThrowRangeError(ctx,"Too many concurrent fetches");
    if (!JS_IsFunction(ctx,argv[4])) return JS_ThrowTypeError(ctx,"Missing fetch callback");
    if (!setup(e)) return JS_ThrowTypeError(ctx,"HTTP client could not initialize");
    struct client *c=calloc(1,sizeof *c);
    if (!c) return JS_ThrowOutOfMemory(ctx);
    c->engine=e;
    c->id=++e->serial;
    c->callback=JS_DupValue(ctx,argv[4]);
    e->fetch[index]=c;
    const char *url=JS_ToCString(ctx,argv[0]), *method=JS_ToCString(ctx,argv[1]);
    bool ok=url && method && configure(c,ctx,url,method,argv[2],argv[3]);
    JS_FreeCString(ctx,url); JS_FreeCString(ctx,method);
    if (!ok) {
        drop(e,index);
        if (JS_HasException(ctx)) return JS_EXCEPTION;
        return JS_ThrowTypeError(ctx,"Use HTTPS or loopback HTTP and a buffered body");
    }
    return JS_NewInt64(ctx,c->id);
}
static NATIVE(cancel_fetch) {
    REQUIRE(1);
    struct engine *e=JS_GetContextOpaque(ctx);
    int64_t id;
    if (JS_ToInt64(ctx,&id,argv[0])) return JS_EXCEPTION;
    for (int i=0;i<MAX_FETCH;i++) if (e->fetch[i] && e->fetch[i]->id==id) { drop(e,i); break; }
    return JS_UNDEFINED;
}

void fetch_wait(struct engine *e, int fd, int timeout) {
    if (!e->multi) {
        struct pollfd pipe={.fd=fd,.events=POLLIN};
        (void)poll(&pipe,1,timeout);
    } else if (!e->fetch_ready) {
        struct curl_waitfd pipe={.fd=fd,.events=CURL_WAIT_POLLIN};
        (void)curl_multi_poll(e->multi,&pipe,1,timeout<0?INT_MAX:timeout,NULL);
    }
}
static JSValue response_headers(JSContext *ctx, struct client *c) {
    JSValue result=JS_NewArray(ctx);
    char *p=(char *)c->headers.data;
    uint32_t i=0;
    while (p && *p) {
        char *end=strchr(p,'\n');
        if (!end) break;
        char *colon=memchr(p,':',(size_t)(end-p));
        if (!colon) break;
        *colon++=0;
        colon+=strspn(colon," \t");
        char *last=end;
        if (last>colon && last[-1]=='\r') --last;
        JSValue pair=JS_NewArray(ctx);
        JS_SetPropertyUint32(ctx,pair,0,JS_NewString(ctx,p));
        JS_SetPropertyUint32(ctx,pair,1,JS_NewStringLen(ctx,colon,(size_t)(last-colon)));
        JS_SetPropertyUint32(ctx,result,i++,pair);
        p=end+1;
    }
    return result;
}
static void complete(struct engine *e, int index, CURLcode rc) {
    JSContext *ctx=e->ctx;
    struct client *c=e->fetch[index];
    long code=0;
    bool ok=rc==CURLE_OK && curl_easy_getinfo(c->handle,CURLINFO_RESPONSE_CODE,&code)==CURLE_OK && code>=200 && code<=599;
    JSValue cb=JS_DupValue(ctx,c->callback);
    JSValue args[]={ok ? JS_NULL : JS_NewString(ctx,"Fetch failed"), JS_NewInt32(ctx,(int32_t)code),
        ok ? response_headers(ctx,c) : JS_UNDEFINED,
        ok ? JS_NewUint8ArrayCopy(ctx,c->body.data,c->body.size) : JS_UNDEFINED};
    drop(e,index);
    invoke(e,cb,4,args);
    JS_FreeValue(ctx,cb);
}
void fetch_tick(struct engine *e) {
    if (!e->multi) return;
    e->fetch_ready=false;
    int running, left;
    CURLMcode rc=curl_multi_perform(e->multi,&running);
    if (rc!=CURLM_OK) {
        for (int i=0;i<MAX_FETCH;i++) if (e->fetch[i]) complete(e,i,CURLE_FAILED_INIT);
        fetch_close(e);
        return;
    }
    CURLMsg *msg;
    while ((msg=curl_multi_info_read(e->multi,&left))) {
        if (msg->msg!=CURLMSG_DONE) continue;
        for (int i=0;i<MAX_FETCH;i++) if (e->fetch[i] && e->fetch[i]->handle==msg->easy_handle) {
            complete(e,i,msg->data.result);
            break;
        }
    }
}
void register_fetch(JSContext *ctx, JSValue obj) {
    register_function(ctx,obj,"fetch",start_fetch,5);
    register_function(ctx,obj,"cancelFetch",cancel_fetch,1);
}
