#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include "quickjs.h"
static JSValue encode(JSContext *ctx, JSValueConst self, int argc, JSValueConst *argv) {
    size_t n;
    const char *bytes=JS_ToCStringLen(ctx,&n,argc?argv[0]:JS_UNDEFINED);
    if(!bytes) return JS_EXCEPTION;
    JSValue result=JS_NewUint8ArrayCopy(ctx,(const uint8_t *)bytes,n);
    JS_FreeCString(ctx,bytes);
    return result;
}
int32_t bless_probe(const char *script, size_t n, const char *in, size_t len, char *out, size_t cap) {
    JSRuntime *rt = JS_NewRuntime();
    JSContext *ctx = JS_NewContext(rt), *job;
    JSValue g = JS_GetGlobalObject(ctx);
    JS_SetPropertyStr(ctx,g,"encodeBytes",JS_NewCFunction(ctx,encode,"encodeBytes",1));
    JS_SetPropertyStr(ctx,g,"name",JS_NewStringLen(ctx,in,len));
    JSValue err = JS_Eval(ctx,"throw Error('test')",19,"error",JS_EVAL_TYPE_GLOBAL);
    int32_t rc = -1;
    if (!JS_IsException(err)) goto finish;
    JS_FreeValue(ctx, JS_GetException(ctx));
    JSValue v = JS_Eval(ctx,script,n,"probe.js",JS_EVAL_TYPE_GLOBAL);
    if (JS_IsException(v)) goto fail;
    JS_FreeValue(ctx,v);
    JSValue done = JS_GetPropertyStr(ctx,g,"ready");
    // No JS until a native pipe read actually completes.
    int p[2];
    if (pipe(p) || write(p[1],"!",1)!=1 || read(p[0],out,1)!=1) goto finish;
    close(p[0]); close(p[1]);
    v = JS_Call(ctx,done,JS_UNDEFINED,0,NULL);
    JS_FreeValue(ctx,done);
    if (JS_IsException(v)) goto fail;
    JS_FreeValue(ctx,v);
    int jobs;
    while ((jobs=JS_ExecutePendingJob(rt,&job))>0) {}
    if (jobs<0) goto fail;
    v=JS_GetPropertyStr(ctx,g,"markup");
    size_t size=0;
    const char *s=JS_ToCStringLen(ctx,&size,v);
    if (s && size<cap) { memcpy(out,s,size); rc=(int32_t)size; }
    JS_FreeCString(ctx,s); JS_FreeValue(ctx,v);
    goto finish;
fail: {
    JSValue e=JS_GetException(ctx);
    const char *why=JS_ToCString(ctx,e);
    fprintf(stderr,"probe: %s\n",why?why:"error");
    JS_FreeCString(ctx,why); JS_FreeValue(ctx,e);
}
finish:
    JS_FreeValue(ctx,g);
    JS_FreeContext(ctx); JS_FreeRuntime(rt);
    return rc;
}
