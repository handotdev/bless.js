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
    c->pending=true;
    if(!raw(c,handler).As<v8::Function>()->Call(c->current(),v8::Undefined(vm),6,args).ToLocal(&result)){
        failed(c,caught);
        return -1;
    }
    return 0;
}
