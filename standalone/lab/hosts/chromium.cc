// V8 link experiment for the existing Bless host. Compile as C++20.
// One owning thread and isolate per application worker. No Node API.
#include "adapter.h"
#include <v8.h>
#include <libplatform/libplatform.h>
#include <atomic>
#include <cassert>
#include <chrono>
#include <condition_variable>
#include <cstdlib>
#include <cstring>
#include <mutex>
#include <thread>
#include <utility>
#include <climits>

extern "C" v8::Platform* v8__Platform__NewDefaultPlatform(int, bool);
extern "C" bool v8__Platform__PumpMessageLoop(v8::Platform*,v8::Isolate*,bool);
extern "C" void v8__Platform__DELETE(v8::Platform*);
using v8::Global;
using v8::Local;
using v8::Isolate;
using v8::HandleScope;
using v8::Value;
using v8::Context;
using v8::String;
using v8::Object;
using v8::TryCatch;

namespace {
struct Platform {
    v8::Platform* p;
    Platform():p(v8__Platform__NewDefaultPlatform(2,false)){
        v8::V8::InitializePlatform(p);
        if(!v8::V8::Initialize())std::abort();
    }
    ~Platform(){
        v8::V8::Dispose();
        v8::V8::DisposePlatform();
        v8__Platform__DELETE(p);
    }
};
v8::Platform *platform(){
    static Platform instance;
    return instance.p;
}
constexpr int MaxFunctions=96,MaxArgs=24;
}
struct LabHandle {
    Global<Value> value;
    JSContext *owner=nullptr;
    size_t refs=0;
    bool number=false,string=false,object=false,array=false,function=false;
    uint8_t *bytes=nullptr;
};
LabHandle lab_null,lab_exception;
struct LabState {
    Isolate *vm=nullptr;
    v8::ArrayBuffer::Allocator *allocator=nullptr;
    Global<Context> context;
    JSValue error=JS_UNDEFINED;
    size_t live=0,heap=0,stack=0;
    int count=0;
    JSCFunction *callbacks[MaxFunctions]={};
    void *opaque=nullptr,*cookie=nullptr;
    LabInterrupt *interrupt=nullptr;
    bool blocking=false,pending=false;
    std::thread watchdog;
    std::mutex lock;
    std::condition_variable changed;
    bool stopping=false;
#ifdef BLESS_LAB_COALESCE
    std::atomic<bool> armed{false};
    std::atomic<unsigned> depth{0};
#else
    bool executing=false;
    size_t turns=0;
#endif
    Local<Context> current(){return context.Get(vm);}
};

namespace {
// Only request interrupts from the watchdog. The existing CPU clock and
// wall deadline must be checked by the actual worker being timed.
void interrupt(Isolate *vm,void *data){
    auto *s=static_cast<LabState*>(data);
    if(s->interrupt(s,s->cookie))vm->TerminateExecution();
}
#ifdef BLESS_LAB_COALESCE
// Wake once for a burst of calls. Sleep indefinitely when idle. Only
// touch the VM via RequestInterrupt and check the turn on its own thread.
void watch(LabState *s){
    std::unique_lock lock(s->lock);
    for(;;){
        s->changed.wait(lock,[&]{return s->armed.load() || s->stopping;});
        if(s->stopping)return;
        if(s->changed.wait_for(lock,std::chrono::milliseconds(125),[&]{return s->stopping;}))return;
        // Clear first. An entering thread either sees false and wakes
        // this monitor or is already counted when we sample the depth.
        s->armed.store(false);
        if(s->depth.load()){
            s->armed.store(true);
            s->vm->RequestInterrupt(interrupt,s);
        }
    }
}
struct Guard {
    JSContext *s;
    Guard(JSContext *c):s(c){
        s->depth.fetch_add(1);
        if(!s->armed.exchange(true)){
            std::lock_guard lock(s->lock);
            s->changed.notify_one();
        }
    }
    ~Guard(){s->depth.fetch_sub(1);}
};
#else
void watch(LabState *s){
    std::unique_lock lock(s->lock);
    while(!s->stopping){
        s->changed.wait(lock,[&]{return s->executing||s->stopping;});
        if(s->stopping)break;
        const auto generation=s->turns;
        const bool changed=s->changed.wait_for(lock,std::chrono::milliseconds(125),[&]{
            return s->turns!=generation || !s->executing || s->stopping;
        });
        if(!changed)s->vm->RequestInterrupt(interrupt,s);
    }
}
struct Guard {
    JSContext *s;
    Guard(JSContext *c):s(c){
        std::lock_guard lock(s->lock);
        s->executing=true;
        s->turns++;
        s->changed.notify_one();
    }
    ~Guard(){
        std::lock_guard lock(s->lock);
        s->executing=false;
        s->changed.notify_one();
    }
};
#endif

bool ordinary(JSValue v){return v && v!=JS_NULL && v!=JS_EXCEPTION;}
Local<Value> raw(JSContext *c,JSValue v){
    if(!v || v==JS_EXCEPTION)return v8::Undefined(c->vm);
    if(v==JS_NULL)return v8::Null(c->vm);
    assert(v->owner==c);
    return v->value.Get(c->vm);
}
JSValue wrap(JSContext *c,Local<Value> value){
    if(value.IsEmpty())return JS_EXCEPTION;
    if(value->IsNull())return JS_NULL;
    if(value->IsUndefined())return JS_UNDEFINED;
    auto *v=new LabHandle();
    v->value.Reset(c->vm,value);
    v->refs=1;v->owner=c;c->live++;
    v->number=value->IsNumber();v->string=value->IsString();v->object=value->IsObject();
    v->array=value->IsArray();v->function=value->IsFunction();
    return v;
}
JSValue failed(JSContext *c,TryCatch &caught){
    if(caught.HasTerminated() || c->vm->IsExecutionTerminating()){
        c->vm->CancelTerminateExecution();
    }else if(!c->error && caught.HasCaught()){
        c->error=wrap(c,caught.Exception());
    }
    return JS_EXCEPTION;
}
Local<String> text(JSContext *c,const char *s){
    return String::NewFromUtf8(c->vm,s).ToLocalChecked();
}
}

JSRuntime *JS_NewRuntime(void){
    platform();
    return new LabState();
}
void JS_SetMemoryLimit(JSRuntime *c,size_t bytes){c->heap=bytes;}
void JS_SetMaxStackSize(JSRuntime *c,size_t bytes){c->stack=bytes;}
void JS_SetCanBlock(JSRuntime *c,bool block){c->blocking=block;}
void JS_SetInterruptHandler(JSRuntime *c,LabInterrupt *callback,void *cookie){
    c->interrupt=callback;c->cookie=cookie;
}
JSContext *JS_NewContext(JSRuntime *c){
    assert(c->interrupt && c->stack && c->heap);
    Isolate::CreateParams p;
    c->allocator=v8::ArrayBuffer::Allocator::NewDefaultAllocator();
    p.array_buffer_allocator=c->allocator;
    p.constraints.ConfigureDefaultsFromHeapSize(0,c->heap);
    p.constraints.set_stack_limit(reinterpret_cast<uint32_t *>(reinterpret_cast<uintptr_t>(&p)-c->stack));
    p.allow_atomics_wait=c->blocking;
    c->vm=Isolate::New(p);
    if(!c->vm)return nullptr;
    c->vm->Enter();
    c->vm->SetMicrotasksPolicy(v8::MicrotasksPolicy::kExplicit);
    c->vm->SetData(0,c);
    HandleScope scope(c->vm);
    auto ctx=Context::New(c->vm);
    if(ctx.IsEmpty()){c->vm->Exit();return nullptr;}
    ctx->Enter();
    c->context.Reset(c->vm,ctx);
    c->watchdog=std::thread(watch,c);
    return c;
}
void JS_SetContextOpaque(JSContext *c,void *p){c->opaque=p;}
void *JS_GetContextOpaque(JSContext *c){return c->opaque;}
void JS_FreeContext(JSContext *c){
    {
        std::lock_guard lock(c->lock);
        c->stopping=true;
        c->changed.notify_one();
    }
    c->watchdog.join();
    JS_FreeValue(c,c->error);
    assert(!c->live);
    {
        HandleScope scope(c->vm);
        c->current()->Exit();
        c->context.Reset();
    }
    c->vm->Exit();
}
void JS_FreeRuntime(JSRuntime *c){
    if(c->vm){
        v8::platform::NotifyIsolateShutdown(platform(),c->vm);
        c->vm->Dispose();
    }
    delete c->allocator;
    delete c;
}
void JS_ComputeMemoryUsage(JSRuntime *c,JSMemoryUsage *m){
    v8::HeapStatistics stats;
    c->vm->GetHeapStatistics(&stats);
    m->memory_used_size=stats.used_heap_size();
    m->malloc_size=stats.total_heap_size();
}
bool JS_IsJobPending(JSRuntime *c){return c->pending;}
int JS_ExecutePendingJob(JSRuntime *c,JSContext **out){
    if(!c->pending)return 0;
    *out=c;c->pending=false;
    HandleScope scope(c->vm);
    Guard active(c);
    TryCatch caught(c->vm);
    c->vm->PerformMicrotaskCheckpoint();
    if(!caught.HasCaught() && !c->vm->IsExecutionTerminating())
        c->pending=v8__Platform__PumpMessageLoop(platform(),c->vm,false);
    if(caught.HasCaught() || c->vm->IsExecutionTerminating()){
        failed(c,caught);return -1;
    }
    return c->pending?1:0;
}
JSValue JS_DupValue(JSContext *c,JSValue v){
    if(ordinary(v)){assert(v->owner==c);v->refs++;}
    return v;
}
void JS_FreeValue(JSContext *c,JSValue v){
    if(!ordinary(v))return;
    assert(v->owner==c && v->refs);
    if(--v->refs)return;
    std::free(v->bytes);delete v;c->live--;
}
bool JS_IsNumber(JSValue v){return ordinary(v) && v->number;}
bool JS_IsString(JSValue v){return ordinary(v) && v->string;}
bool JS_IsArray(JSValue v){return ordinary(v) && v->array;}
bool JS_IsObject(JSValue v){return ordinary(v) && v->object;}
bool JS_IsFunction(JSContext *,JSValue v){return ordinary(v) && v->function;}
bool JS_HasException(JSContext *c){return c->error!=JS_UNDEFINED;}
JSValue JS_GetException(JSContext *c){return std::exchange(c->error,JS_UNDEFINED);}
JSValue JS_Throw(JSContext *c,JSValue error){
    JS_FreeValue(c,c->error);
    c->error=error;
    return JS_EXCEPTION;
}
extern "C" JSValue lab_raise(JSContext *c,const char *type,const char *message){
    HandleScope handles(c->vm);
    const auto why=text(c,message);
    if(!c->error)c->error=wrap(c,!std::strcmp(type,"TypeError")?v8::Exception::TypeError(why):
        !std::strcmp(type,"RangeError")?v8::Exception::RangeError(why):v8::Exception::Error(why));
    return JS_EXCEPTION;
}

JSValue JS_NewBool(JSContext *c,bool v){
    HandleScope scope(c->vm);
    return wrap(c,v8::Boolean::New(c->vm,v));
}
JSValue JS_NewFloat64(JSContext *c,double n){
    HandleScope scope(c->vm);
    return wrap(c,v8::Number::New(c->vm,n));
}
int JS_ToFloat64(JSContext *c,double *n,JSValue v){
    HandleScope scope(c->vm);
    TryCatch caught(c->vm);
    if(!raw(c,v)->NumberValue(c->current()).To(n)){failed(c,caught);return -1;}
    return 0;
}
JSValue JS_NewStringLen(JSContext *c,const char *s,size_t n){
    HandleScope scope(c->vm);
    Local<String> value;
    if(n>INT_MAX || !String::NewFromUtf8(c->vm,n?s:"",v8::NewStringType::kNormal,(int)n).ToLocal(&value))
        return JS_ThrowRangeError(c,"Invalid string length");
    return wrap(c,value);
}
const char *JS_ToCStringLen(JSContext *c,size_t *size,JSValue v){
    HandleScope scope(c->vm);
    TryCatch caught(c->vm);
    String::Utf8Value out(c->vm,raw(c,v));
    if(!*out){failed(c,caught);return nullptr;}
    const size_t n=out.length();
    char *copy=(char *)std::malloc(n+1);
    if(!copy){JS_ThrowOutOfMemory(c);return nullptr;}
    std::memcpy(copy,*out,n);copy[n]='\0';
    if(size)*size=n;
    return copy;
}
JSValue JS_GetGlobalObject(JSContext *c){
    HandleScope scope(c->vm);
    return wrap(c,c->current()->Global());
}
JSValue JS_NewArray(JSContext *c){
    HandleScope scope(c->vm);
    return wrap(c,v8::Array::New(c->vm));
}
JSValue JS_NewObject(JSContext *c){
    HandleScope scope(c->vm);
    return wrap(c,Object::New(c->vm));
}
JSValue JS_NewObjectProto(JSContext *c,JSValue proto){
    HandleScope scope(c->vm);
    return wrap(c,Object::New(c->vm,raw(c,proto),nullptr,nullptr,0));
}
int JS_GetLength(JSContext *c,JSValue v,int64_t *n){
    if(!JS_IsArray(v)){JS_ThrowTypeError(c,"Expected array");return -1;}
    HandleScope scope(c->vm);
    *n=raw(c,v).As<v8::Array>()->Length();
    return 0;
}
JSValue JS_NewUint8ArrayCopy(JSContext *c,const uint8_t *data,size_t n){
    HandleScope scope(c->vm);
    auto ab=v8::ArrayBuffer::New(c->vm,n);
    if(n)std::memcpy(ab->Data(),data,n);
    return wrap(c,v8::Uint8Array::New(ab,0,n));
}
uint8_t *JS_GetUint8Array(JSContext *c,size_t *n,JSValue v){
    HandleScope scope(c->vm);
    *n=0;
    auto value=raw(c,v);
    if(!value->IsUint8Array()){JS_ThrowTypeError(c,"Expected Uint8Array");return nullptr;}
    auto bytes=value.As<v8::Uint8Array>();
    const size_t len=bytes->ByteLength();
    uint8_t *buf=(uint8_t *)std::malloc(len?len:1);
    if(!buf){JS_ThrowOutOfMemory(c);return nullptr;}
    if(len && bytes->CopyContents(buf,len)!=len){
        std::free(buf);JS_ThrowTypeError(c,"Invalid byte array");return nullptr;
    }
    std::free(v->bytes);v->bytes=buf;
    *n=len;
    return buf;
}
namespace {
template<class Key>
JSValue get(JSContext *c,JSValue obj,Key key){
    if(!JS_IsObject(obj))return JS_UNDEFINED;
    TryCatch caught(c->vm);
    Local<Value> result;
    if(!raw(c,obj).As<Object>()->Get(c->current(),key).ToLocal(&result))
        return failed(c,caught);
    return wrap(c,result);
}
template<class Key>
int set(JSContext *c,JSValue obj,Key key,JSValue val){
    TryCatch caught(c->vm);
    const bool ok=JS_IsObject(obj) && val!=JS_EXCEPTION &&
        raw(c,obj).As<Object>()->Set(c->current(),key,raw(c,val)).FromMaybe(false);
    JS_FreeValue(c,val);
    if(!ok){failed(c,caught);return -1;}
    return 1;
}
void callback(const v8::FunctionCallbackInfo<Value>& args){
    auto *vm=args.GetIsolate();
    auto *c=static_cast<JSContext *>(vm->GetData(0));
    const auto index=args.Data().As<v8::Int32>()->Value();
    const int n=args.Length();
    JSValue result;
    if(n>MaxArgs || index<0 || index>=c->count)
        result=JS_ThrowTypeError(c,"Invalid native callback");
    else{
        JSValue values[MaxArgs];
        for(int i=0;i<n;i++)values[i]=wrap(c,args[i]);
        result=c->callbacks[index](c,JS_UNDEFINED,n,values);
        for(int i=0;i<n;i++)JS_FreeValue(c,values[i]);
    }
    if(JS_IsException(result)||JS_HasException(c)){
        JS_FreeValue(c,result);
        if(vm->IsExecutionTerminating())return;
        if(!JS_HasException(c))JS_ThrowPlainError(c,"Native call failed");
        JSValue exception=JS_GetException(c);
        auto error=raw(c,exception);
        JS_FreeValue(c,exception);
        vm->ThrowException(error);
    }else{
        args.GetReturnValue().Set(raw(c,result));
        JS_FreeValue(c,result);
    }
}
}
JSValue JS_GetPropertyStr(JSContext *c,JSValue obj,const char *name){
    HandleScope scope(c->vm);
    return get(c,obj,text(c,name));
}
JSValue JS_GetPropertyUint32(JSContext *c,JSValue obj,uint32_t i){
    HandleScope scope(c->vm);
    return get(c,obj,i);
}
int JS_SetPropertyStr(JSContext *c,JSValue obj,const char *name,JSValue v){
    HandleScope scope(c->vm);
    return set(c,obj,text(c,name),v);
}
int JS_SetPropertyUint32(JSContext *c,JSValue obj,uint32_t i,JSValue v){
    HandleScope scope(c->vm);
    return set(c,obj,i,v);
}
JSValue JS_NewCFunction(JSContext *c,JSCFunction *call,const char *name,int len){
    HandleScope scope(c->vm);
    assert(c->count<MaxFunctions);
    auto key=v8::Int32::New(c->vm,c->count);
    c->callbacks[c->count++]=call;
    auto fn=v8::Function::New(c->current(),callback,key,len,v8::ConstructorBehavior::kThrow).ToLocalChecked();
    fn->SetName(text(c,name));
    return wrap(c,fn);
}
JSValue JS_Eval(JSContext *c,const char *src,size_t n,const char *,int flags){
    assert(flags==JS_EVAL_TYPE_GLOBAL && n<=INT_MAX);
    HandleScope scope(c->vm);
    Guard guard(c);
    TryCatch caught(c->vm);
    Local<String> str;
    Local<v8::Script> script;
    Local<Value> out;
    c->pending=true;
    if(!String::NewFromUtf8(c->vm,src,v8::NewStringType::kNormal,(int)n).ToLocal(&str) ||
       !v8::Script::Compile(c->current(),str).ToLocal(&script) ||
       !script->Run(c->current()).ToLocal(&out))
        return failed(c,caught);
    return wrap(c,out);
}
JSValue JS_Call(JSContext *c,JSValue fn,JSValue receiver,int n,JSValue *args){
    if(!JS_IsFunction(c,fn) || n<0 || n>MaxArgs)return JS_ThrowTypeError(c,"Bad JavaScript call");
    HandleScope scope(c->vm);
    Guard guard(c);
    TryCatch caught(c->vm);
    Local<Value> values[MaxArgs],result;
    for(int i=0;i<n;i++)values[i]=raw(c,args[i]);
    auto f=raw(c,fn).As<v8::Function>();
    c->pending=true;
    if(!f->Call(c->current(),raw(c,receiver),n,values).ToLocal(&result))return failed(c,caught);
    return wrap(c,result);
}
