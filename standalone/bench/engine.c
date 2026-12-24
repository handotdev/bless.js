// Test-only QuickJS embedding for the paired render study. No IO bindings
// are installed. Receive a trusted, locally generated benchmark over stdin.
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include "quickjs.h"

static JSValue now(JSContext *ctx, JSValueConst receiver, int argc, JSValueConst *argv) {
    (void)receiver; (void)argc; (void)argv;
    struct timespec t;
    if (clock_gettime(CLOCK_MONOTONIC,&t)) return JS_ThrowInternalError(ctx,"clock error");
    return JS_NewFloat64(ctx,t.tv_sec*1000.0+t.tv_nsec/1000000.0);
}
static void failure(JSContext *ctx) {
    JSValue ex=JS_GetException(ctx);
    const char *msg=JS_ToCString(ctx,ex);
    fprintf(stderr,"%s\n",msg?msg:"uncaught exception");
    JS_FreeCString(ctx,msg);
    JS_FreeValue(ctx,ex);
}
int main(void) {
    size_t limit=16u<<20;
    char *source=malloc(limit+1);
    if (!source) return 2;
    size_t n=fread(source,1,limit,stdin);
    if (!feof(stdin)||ferror(stdin)||n==0) { free(source); return 3; }
    source[n]=0;
    JSRuntime *rt=JS_NewRuntime();
    if (!rt) { free(source); return 4; }
    JS_SetMemoryLimit(rt,192u<<20);
    JS_SetMaxStackSize(rt,2u<<20);
    JSContext *ctx=JS_NewContext(rt),*job=NULL;
    if (!ctx) { free(source); JS_FreeRuntime(rt); return 5; }
    int rc=1;
    JSValue global=JS_GetGlobalObject(ctx);
    if (JS_SetPropertyStr(ctx,global,"__clock",JS_NewCFunction(ctx,now,"__clock",0))<0) {
        free(source); failure(ctx); goto done;
    }
    JSValue v=JS_Eval(ctx,source,n,"paired-render.js",JS_EVAL_TYPE_GLOBAL);
    free(source);
    if (JS_IsException(v)) { failure(ctx); goto done; }
    JS_FreeValue(ctx,v);
    int state;
    while ((state=JS_ExecutePendingJob(rt,&job))>0) {}
    if (state<0) { failure(job?job:ctx); goto done; }
    v=JS_GetPropertyStr(ctx,global,"__result");
    if (JS_IsString(v)) {
        size_t size;
        const char *text=JS_ToCStringLen(ctx,&size,v);
        if (text && size && fwrite(text,1,size,stdout)==size && !fflush(stdout)) rc=0;
        JS_FreeCString(ctx,text);
    } else fprintf(stderr,"Renderer did not complete\n");
    JS_FreeValue(ctx,v);
done:
    JS_FreeValue(ctx,global);
    JS_FreeContext(ctx);
    JS_FreeRuntime(rt);
    return rc;
}
