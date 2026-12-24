// Keep only the worker-local numeric ID on an async continuation. Never
// expose it to user code or keep the request, body or socket alive.
struct RequestScope {
    Isolate *vm;
    Local<v8::Data> before;
    RequestScope(Isolate *isolate, Local<Value> value)
        : vm(isolate), before(vm->GetContinuationPreservedEmbedderData()) {
        vm->SetContinuationPreservedEmbedderData(value);
    }
    ~RequestScope(){vm->SetContinuationPreservedEmbedderData(before);}
};
extern "C" int64_t vessel_context(JSContext *c) {
    HandleScope scope(c->vm);
    auto data=c->vm->GetContinuationPreservedEmbedderData();
    if(data.IsEmpty()||!data->IsValue()||!data.As<Value>()->IsNumber())return 0;
    return static_cast<int64_t>(data.As<v8::Number>()->Value());
}
extern "C" void vessel_after_turn(JSContext *c,void (*fn)(void *),void *arg) {
    c->vm->EnqueueMicrotask(fn,arg);
    c->pending=true;
}
extern "C" JSValue vessel_timer_call(JSContext *c,JSValue fn,int64_t owner) {
    HandleScope scope(c->vm);
    RequestScope active(c->vm,v8::Number::New(c->vm,static_cast<double>(owner)));
    return JS_Call(c,fn,JS_UNDEFINED,0,nullptr);
}

// Enter the application once with a single handle scope. The incoming
// message already belongs to the worker. Retain no reference to it.
extern "C" int vessel_dispatch(JSContext *c, JSValue handler, int64_t id,
    const char *route,const char *method,const char *target,
    const vessel_field *fields,size_t count,const uint8_t *body,size_t size) {
    if(!JS_IsFunction(c,handler)||count>VESSEL_MAX_FIELDS)return -1;
    auto *vm=c->vm;
    HandleScope scope(vm);
    Guard guard(c);
    TryCatch caught(vm);
    Local<Value> rows[VESSEL_MAX_FIELDS];
    for(size_t i=0;i<count;i++){
        Local<Value> pair[]={text(c,fields[i].name),text(c,fields[i].value)};
        rows[i]=v8::Array::New(vm,pair,2);
    }
    Local<Value> data=v8::Undefined(vm);
    if(size){
        auto b=v8::ArrayBuffer::New(vm,size);
        std::memcpy(b->Data(),body,size);
        data=v8::Uint8Array::New(b,0,size);
    }
    Local<Value> args[]={v8::Number::New(vm,static_cast<double>(id)),text(c,route),
        text(c,method),text(c,target),v8::Array::New(vm,rows,count),data};
    Local<Value> result;
    RequestScope active(vm,args[0]);
    c->pending=true;
    if(!raw(c,handler).As<v8::Function>()->Call(c->current(),v8::Undefined(vm),6,args).ToLocal(&result)){
        failed(c,caught);
        return -1;
    }
    return 0;
}
