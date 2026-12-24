// VM-independent conversions shared by the isolated bridge trials.
#include "adapter.h"
#include <math.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
JSValue lab_raise(JSContext *,const char *,const char *);
JSValue JS_NewInt32(JSContext *ctx,int32_t n){return JS_NewFloat64(ctx,(double)n);}
JSValue JS_NewInt64(JSContext *ctx,int64_t n){return JS_NewFloat64(ctx,(double)n);}
JSValue JS_NewString(JSContext *ctx,const char *s){return JS_NewStringLen(ctx,s,strlen(s));}
const char *JS_ToCString(JSContext *ctx,JSValue v){return JS_ToCStringLen(ctx,NULL,v);}
void JS_FreeCString(JSContext *ctx,const char *s){(void)ctx;free((void *)s);}

int JS_ToInt64(JSContext *ctx,int64_t *n,JSValue v){
    double x;
    if(JS_ToFloat64(ctx,&x,v))return -1;
    if(!isfinite(x)||fabs(x)>9007199254740991.0){
        JS_ThrowRangeError(ctx,"Unsafe integer");return -1;
    }
    *n=(int64_t)x;
    return 0;
}
int JS_ToInt32(JSContext *ctx,int32_t *n,JSValue v){
    int64_t x;
    if(JS_ToInt64(ctx,&x,v))return -1;
    if(x<INT32_MIN||x>INT32_MAX){JS_ThrowRangeError(ctx,"Expected a 32 bit integer");return -1;}
    *n=(int32_t)x;
    return 0;
}
int JS_ToIndex(JSContext *ctx,uint64_t *n,JSValue v){
    int64_t x;
    if(JS_ToInt64(ctx,&x,v))return -1;
    if(x<0){JS_ThrowRangeError(ctx,"Negative array index");return -1;}
    *n=(uint64_t)x;
    return 0;
}
JSValue JS_ThrowOutOfMemory(JSContext *ctx){return lab_raise(ctx,"Error","Out of memory");}
#define LAB_ERROR(fn,type) JSValue fn(JSContext *ctx,const char *format,...){ \
    char why[1024]; va_list ap; va_start(ap,format); \
    vsnprintf(why,sizeof why,format,ap); va_end(ap); \
    return lab_raise(ctx,type,why); }
LAB_ERROR(JS_ThrowTypeError,"TypeError")
LAB_ERROR(JS_ThrowRangeError,"RangeError")
LAB_ERROR(JS_ThrowPlainError,"Error")
