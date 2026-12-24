// macOS-only lab adapter. Never included in a framework build.
// Each JSC context lives on one worker thread. This experiment uses only
// trusted local fixtures and the public C API of the installed framework.
#include "adapter.h"
#include <CoreFoundation/CoreFoundation.h>
#include <JavaScriptCore/JavaScript.h>
#include <JavaScriptCore/JSStringRefCF.h>
#include <assert.h>
#include <stdlib.h>
#include <string.h>

struct LabHandle {
    JSValueRef value;
    JSContext *owner;
    size_t refs;
    uint8_t *bytes;
};
struct LabHandle lab_null,lab_exception;
enum { SLOTS=96, ARGS=24 };
struct LabState {
    JSGlobalContextRef js;
    void *opaque;
    JSValue error;
    size_t count;
    struct {JSObjectRef key; JSCFunction *call;} functions[SLOTS];
    size_t live;
};
static _Thread_local JSContext *active;

static bool ordinary(JSValue v){return v && v!=JS_NULL && v!=JS_EXCEPTION;}
static JSValueRef raw(JSContext *c,JSValue v){
    if(!v || v==JS_EXCEPTION)return JSValueMakeUndefined(c->js);
    if(v==JS_NULL)return JSValueMakeNull(c->js);
    assert(v->owner==c);
    return v->value;
}
static JSValue wrap(JSContext *c,JSValueRef value){
    if(!value)return JS_EXCEPTION;
    if(JSValueIsNull(c->js,value))return JS_NULL;
    if(JSValueIsUndefined(c->js,value))return JS_UNDEFINED;
    JSValueProtect(c->js,value);
    JSValue v=calloc(1,sizeof *v);
    if(!v)abort();
    v->value=value;v->refs=1;v->owner=c;c->live++;
    return v;
}
JSValue JS_DupValue(JSContext *c,JSValue v){
    if(ordinary(v)){assert(v->owner==c);v->refs++;}
    return v;
}
void JS_FreeValue(JSContext *c,JSValue v){
    if(!ordinary(v))return;
    assert(v->owner==c && v->refs);
    if(--v->refs)return;
    JSValueUnprotect(c->js,v->value);
    free(v->bytes);free(v);
    c->live--;
}
JSRuntime *JS_NewRuntime(void){
    assert(!active);
    return calloc(1,sizeof(JSRuntime));
}
JSContext *JS_NewContext(JSRuntime *c){
    c->js=JSGlobalContextCreate(NULL);
    if(!c->js)return NULL;
    active=c;
    return c;
}
void JS_SetContextOpaque(JSContext *c,void *p){c->opaque=p;}
void *JS_GetContextOpaque(JSContext *c){return c->opaque;}
void JS_FreeContext(JSContext *c){
    assert(c==active);
    JS_FreeValue(c,c->error);
    for(size_t i=0;i<c->count;i++)JSValueUnprotect(c->js,c->functions[i].key);
    assert(!c->live);
    JSGlobalContextRelease(c->js);
    active=NULL;
}
void JS_FreeRuntime(JSRuntime *rt){free(rt);}
bool JS_IsNumber(JSValue v){return ordinary(v) && JSValueIsNumber(v->owner->js,v->value);}
bool JS_IsString(JSValue v){return ordinary(v) && JSValueIsString(v->owner->js,v->value);}
bool JS_IsArray(JSValue v){return ordinary(v) && JSValueIsArray(v->owner->js,v->value);}
bool JS_IsObject(JSValue v){return ordinary(v) && JSValueIsObject(v->owner->js,v->value);}
bool JS_IsFunction(JSContext *c,JSValue v){
    return JS_IsObject(v) && JSObjectIsFunction(c->js,(JSObjectRef)v->value);
}

bool JS_HasException(JSContext *c){return c->error!=JS_UNDEFINED;}
JSValue JS_GetException(JSContext *c){
    JSValue e=c->error;c->error=JS_UNDEFINED;
    return e;
}
static JSValue finish(JSContext *c,JSValueRef value,JSValueRef exception){
    if(!exception)return wrap(c,value);
    if(!c->error)c->error=wrap(c,exception);
    return JS_EXCEPTION;
}
JSValue lab_raise(JSContext *c,const char *type,const char *message){
    JSStringRef s=JSStringCreateWithUTF8CString(message);
    JSValueRef reason=JSValueMakeString(c->js,s),error=NULL;
    JSStringRelease(s);
    JSStringRef key=JSStringCreateWithUTF8CString(type);
    JSValueRef ctor=JSObjectGetProperty(c->js,JSContextGetGlobalObject(c->js),key,&error);
    JSStringRelease(key);
    JSValueRef ex=error;
    if(!ex && ctor && JSValueIsObject(c->js,ctor) && JSObjectIsConstructor(c->js,(JSObjectRef)ctor))
        ex=JSObjectCallAsConstructor(c->js,(JSObjectRef)ctor,1,&reason,&error);
    return finish(c,NULL,ex?ex:reason);
}
JSValue JS_NewBool(JSContext *c,bool b){return wrap(c,JSValueMakeBoolean(c->js,b));}
JSValue JS_NewFloat64(JSContext *c,double n){return wrap(c,JSValueMakeNumber(c->js,n));}
int JS_ToFloat64(JSContext *c,double *n,JSValue v){
    JSValueRef error=NULL;
    *n=JSValueToNumber(c->js,raw(c,v),&error);
    if(error){finish(c,NULL,error);return -1;}
    return 0;
}
static JSStringRef string(const char *s,size_t n){
    if(!n)return JSStringCreateWithUTF8CString("");
    CFStringRef cf=CFStringCreateWithBytes(NULL,(const UInt8 *)s,(CFIndex)n,kCFStringEncodingUTF8,false);
    if(!cf)return NULL;
    JSStringRef text=JSStringCreateWithCFString(cf);
    CFRelease(cf);
    return text;
}
JSValue JS_NewStringLen(JSContext *c,const char *s,size_t n){
    JSStringRef text=string(s,n);
    if(!text)return JS_ThrowTypeError(c,"Expected UTF-8 text");
    JSValue result=wrap(c,JSValueMakeString(c->js,text));
    JSStringRelease(text);
    return result;
}
const char *JS_ToCStringLen(JSContext *c,size_t *n,JSValue v){
    JSValueRef error=NULL;
    JSStringRef s=JSValueToStringCopy(c->js,raw(c,v),&error);
    if(!s){finish(c,NULL,error);return NULL;}
    size_t max=JSStringGetMaximumUTF8CStringSize(s);
    char *out=malloc(max);
    size_t written=out?JSStringGetUTF8CString(s,out,max):0;
    JSStringRelease(s);
    if(!written){free(out);JS_ThrowTypeError(c,"Could not convert text");return NULL;}
    if(n)*n=written-1;
    return out;
}

JSValue JS_NewUint8ArrayCopy(JSContext *c,const uint8_t *src,size_t size){
    JSValueRef error=NULL;
    JSObjectRef array=JSObjectMakeTypedArray(c->js,kJSTypedArrayTypeUint8Array,size,&error);
    if(!array||error)return finish(c,NULL,error);
    JSValue out=wrap(c,array);
    if(size){
        void *data=JSObjectGetTypedArrayBytesPtr(c->js,array,&error);
        if(!data||error){JS_FreeValue(c,out);return finish(c,NULL,error);}
        memcpy(data,src,size);
    }
    return out;
}
// JSC promises only a temporary pointer. Copy the exact view while it is
// valid. Its native owner retains the bytes through the enclosing callback.
uint8_t *JS_GetUint8Array(JSContext *c,size_t *n,JSValue v){
    JSValueRef error=NULL;
    *n=0;
    if(JSValueGetTypedArrayType(c->js,raw(c,v),&error)!=kJSTypedArrayTypeUint8Array || error){
        JS_ThrowTypeError(c,"Expected Uint8Array");return NULL;
    }
    JSObjectRef a=(JSObjectRef)v->value;
    size_t len=JSObjectGetTypedArrayByteLength(c->js,a,&error);
    if(error){finish(c,NULL,error);return NULL;}
    size_t offset=JSObjectGetTypedArrayByteOffset(c->js,a,&error);
    if(error){finish(c,NULL,error);return NULL;}
    JSObjectRef buffer=JSObjectGetTypedArrayBuffer(c->js,a,&error);
    if(error||!buffer){finish(c,NULL,error);return NULL;}
    size_t total=JSObjectGetArrayBufferByteLength(c->js,buffer,&error);
    if(error || offset>total || len>total-offset){
        JS_ThrowRangeError(c,"Invalid typed array view");return NULL;
    }
    uint8_t *copy=malloc(len?len:1);
    if(!copy){JS_ThrowOutOfMemory(c);return NULL;}
    if(len){
        const uint8_t *src=JSObjectGetArrayBufferBytesPtr(c->js,buffer,&error);
        if(!src || error){free(copy);JS_ThrowTypeError(c,"Buffer unavailable");return NULL;}
        memcpy(copy,src+offset,len);
    }
    free(v->bytes);v->bytes=copy;
    *n=len;
    return copy;
}
JSValue JS_GetGlobalObject(JSContext *c){return wrap(c,JSContextGetGlobalObject(c->js));}
JSValue JS_NewArray(JSContext *c){
    JSValueRef error=NULL;
    JSValueRef out=JSObjectMakeArray(c->js,0,NULL,&error);
    return finish(c,out,error);
}
JSValue JS_NewObject(JSContext *c){return wrap(c,JSObjectMake(c->js,NULL,NULL));}
JSValue JS_NewObjectProto(JSContext *c,JSValue proto){
    JSValue out=JS_NewObject(c);
    JSObjectSetPrototype(c->js,(JSObjectRef)out->value,raw(c,proto));
    return out;
}
JSValue JS_GetPropertyStr(JSContext *c,JSValue obj,const char *key){
    JSValueRef error=NULL;
    if(!JS_IsObject(obj))return JS_UNDEFINED;
    JSStringRef name=JSStringCreateWithUTF8CString(key);
    JSValueRef out=JSObjectGetProperty(c->js,(JSObjectRef)obj->value,name,&error);
    JSStringRelease(name);
    return finish(c,out,error);
}
JSValue JS_GetPropertyUint32(JSContext *c,JSValue obj,uint32_t index){
    JSValueRef error=NULL;
    if(!JS_IsObject(obj))return JS_UNDEFINED;
    JSValueRef out=JSObjectGetPropertyAtIndex(c->js,(JSObjectRef)obj->value,index,&error);
    return finish(c,out,error);
}
int JS_GetLength(JSContext *c,JSValue a,int64_t *n){
    JSValue length=JS_GetPropertyStr(c,a,"length");
    int rc=JS_IsException(length)?-1:JS_ToInt64(c,n,length);
    JS_FreeValue(c,length);
    return rc;
}
static int put(JSContext *c,JSValue obj,JSStringRef key,uint32_t index,JSValue v){
    JSValueRef error=NULL;
    if(JS_IsException(v)||!JS_IsObject(obj)){JS_FreeValue(c,v);return -1;}
    if(key)JSObjectSetProperty(c->js,(JSObjectRef)obj->value,key,raw(c,v),kJSPropertyAttributeNone,&error);
    else JSObjectSetPropertyAtIndex(c->js,(JSObjectRef)obj->value,index,raw(c,v),&error);
    if(error)finish(c,NULL,error);
    JS_FreeValue(c,v);
    return error?-1:1;
}
int JS_SetPropertyStr(JSContext *c,JSValue obj,const char *key,JSValue v){
    JSStringRef name=JSStringCreateWithUTF8CString(key);
    int status=put(c,obj,name,0,v);
    JSStringRelease(name);
    return status;
}
int JS_SetPropertyUint32(JSContext *c,JSValue obj,uint32_t index,JSValue v){
    return put(c,obj,NULL,index,v);
}
static JSValueRef callback(JSContextRef ctx,JSObjectRef fn,JSObjectRef self,
                          size_t argc,const JSValueRef argv[],JSValueRef *exception){
    JSContext *c=active;
    assert(c && JSContextGetGlobalContext(ctx)==c->js);
    (void)self;
    size_t slot=0;
    while(slot<c->count && c->functions[slot].key!=fn)slot++;
    JSValue args[ARGS],result;
    if(argc>ARGS || slot==c->count)result=JS_ThrowTypeError(c,"Unknown native function or argument count");
    else{
        for(size_t i=0;i<argc;i++)args[i]=wrap(c,argv[i]);
        result=c->functions[slot].call(c,JS_UNDEFINED,(int)argc,args);
        for(size_t i=0;i<argc;i++)JS_FreeValue(c,args[i]);
    }
    if(JS_IsException(result) || JS_HasException(c)){
        JS_FreeValue(c,result);
        if(!JS_HasException(c))JS_ThrowPlainError(c,"Native call failed");
        JSValue error=JS_GetException(c);
        *exception=raw(c,error);
        JS_FreeValue(c,error);
        return NULL;
    }
    JSValueRef ret=raw(c,result);
    JS_FreeValue(c,result);
    return ret;
}
JSValue JS_NewCFunction(JSContext *c,JSCFunction *fn,const char *key,int length){
    (void)length;
    assert(c->count<SLOTS);
    JSStringRef name=JSStringCreateWithUTF8CString(key);
    JSObjectRef obj=JSObjectMakeFunctionWithCallback(c->js,name,callback);
    JSStringRelease(name);
    JSValueProtect(c->js,obj);
    c->functions[c->count].key=obj;
    c->functions[c->count++].call=fn;
    return wrap(c,obj);
}
JSValue JS_Eval(JSContext *c,const char *s,size_t n,const char *filename,int mode){
    assert(mode==JS_EVAL_TYPE_GLOBAL);
    JSStringRef text=string(s,n);
    if(!text)return JS_ThrowTypeError(c,"Invalid script encoding");
    JSStringRef file=JSStringCreateWithUTF8CString(filename);
    JSValueRef error=NULL;
    JSValueRef value=JSEvaluateScript(c->js,text,NULL,file,1,&error);
    JSStringRelease(file);
    JSStringRelease(text);
    return finish(c,value,error);
}
JSValue JS_Call(JSContext *c,JSValue fn,JSValue receiver,int argc,JSValue *argv){
    assert(JS_IsUndefined(receiver));
    if(!JS_IsFunction(c,fn)||argc<0||argc>ARGS)return JS_ThrowTypeError(c,"Invalid callback");
    JSValueRef args[ARGS],error=NULL;
    for(int i=0;i<argc;i++)args[i]=raw(c,argv[i]);
    JSValueRef result=JSObjectCallAsFunction(c->js,(JSObjectRef)fn->value,NULL,(size_t)argc,args,&error);
    return finish(c,result,error);
}
