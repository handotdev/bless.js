#include "engine.h"
#include <stdarg.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>

bool append(struct buffer *b, const void *data, size_t n) {
    if (n > MAX_BYTES - b->size) return false;
    size_t end = b->size+n;
    if (end+1 > b->capacity) {
        size_t cap = b->capacity ? b->capacity*2 : 512;
        if (cap<end+1) cap=end+1;
        if (cap>MAX_BYTES+1) cap=MAX_BYTES+1;
        void *next = realloc(b->data,cap);
        if (!next) return false;
        b->data=next; b->capacity=cap;
    }
    if (n) memcpy(b->data+b->size,data,n);
    b->size = end;
    b->data[end]=0;
    return true;
}
bool put(struct buffer *b, const char *s) { return append(b,s,strlen(s)); }
bool format(struct buffer *b, const char *fmt, ...) {
    va_list args;
    va_start(args,fmt);
    char line[512];
    int n = vsnprintf(line,sizeof line,fmt,args);
    va_end(args);
    return n>=0 && (size_t)n<sizeof line && append(b,line,(size_t)n);
}
static bool allowed(const char *name, const char *value, size_t n, size_t v) {
    if (!n || n>1024 || v>MAX_HEADERS || strlen(name)!=n || strlen(value)!=v) return false;
    if (strspn(name,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!#$%&'*+-.^_`|~")!=n)
        return false;
    for (size_t i=0;i<v;i++) {
        unsigned char c = value[i];
        if ((c<32 && c!='\t') || c==127) return false;
    }
    return true;
}
static bool transport(const char *name) {
    return !strcasecmp(name,"connection") || !strcasecmp(name,"keep-alive") ||
        !strcasecmp(name,"content-length") || !strcasecmp(name,"transfer-encoding") ||
        !strcasecmp(name,"upgrade") || !strcasecmp(name,"trailer") || !strcasecmp(name,"te") ||
        !strcasecmp(name,"x-bless-engine") || !strcasecmp(name,"x-vessel-request-id") ||
        !strcasecmp(name,"proxy-connection") || !strcasecmp(name,"proxy-authorization") ||
        !strcasecmp(name,"proxy-authenticate");
}
bool headers(JSContext *ctx, struct buffer *b, JSValueConst pairs, bool outbound) {
    int64_t len;
    if (!JS_IsArray(pairs) || JS_GetLength(ctx,pairs,&len) || len<0 || len>512) return false;
    for (uint32_t i=0;i<(uint32_t)len;i++) {
        JSValue pair = JS_GetPropertyUint32(ctx,pairs,i);
        if (!JS_IsArray(pair)) { JS_FreeValue(ctx,pair); return false; }
        JSValue k = JS_GetPropertyUint32(ctx,pair,0), v = JS_GetPropertyUint32(ctx,pair,1);
        size_t nk=0,nv=0;
        const char *name = JS_IsString(k) ? JS_ToCStringLen(ctx,&nk,k) : NULL;
        const char *value = JS_IsString(v) ? JS_ToCStringLen(ctx,&nv,v) : NULL;
        bool ok = name && value && allowed(name,value,nk,nv);
        if (ok && !transport(name) && !(outbound && (!strcasecmp(name,"host") || !strcasecmp(name,"accept-encoding") || !strcasecmp(name,"expect")))) {
            ok = append(b,name,nk) && put(b,": ") && append(b,value,nv) && put(b,"\r\n") && b->size<=MAX_HEADERS;
        }
        JS_FreeCString(ctx,name); JS_FreeCString(ctx,value);
        JS_FreeValue(ctx,pair); JS_FreeValue(ctx,k); JS_FreeValue(ctx,v);
        if (!ok) return false;
    }
    return true;
}
