// These helpers live in the same translation unit as the embedding layer.
// No V8 value here outlives the handle scope or crosses a worker thread.
extern "C" bool vessel_append_pair(JSContext *c,JSValue pairs,uint32_t i,
                                   const char *name,const char *value) {
    HandleScope scope(c->vm);
    TryCatch caught(c->vm);
    if(!JS_IsArray(pairs))return false;
    Local<Value> fields[]={text(c,name),text(c,value)};
    auto pair=v8::Array::New(c->vm,fields,2);
    auto array=raw(c,pairs).As<v8::Array>();
    if(array->CreateDataProperty(c->current(),i,pair).FromMaybe(false))return true;
    failed(c,caught);
    return false;
}
namespace {
// One short field fits on the stack. Reserve enough space for arbitrary
// UTF-16, preserving embedded NULs so the C validator can reject them.
struct EncodedField {
    char small[512];
    char *bytes=small;
    size_t size=0;
    EncodedField()=default;
    EncodedField(const EncodedField&)=delete;
    ~EncodedField(){if(bytes!=small)std::free(bytes);}
    bool encode(Isolate *vm,Local<String> value,size_t limit){
        const auto length=static_cast<size_t>(value->Length());
        if(length>limit)return false;
        const auto cap=length*3+1;
        if(cap>sizeof(small)){
            bytes=static_cast<char *>(std::malloc(cap));
            if(!bytes)return false;
        }
        size_t units=0;
        size=value->WriteUtf8(vm,bytes,cap-1,String::WriteFlags::kReplaceInvalidUtf8,&units);
        if(units!=length||size>limit||size>=cap)return false;
        bytes[size]='\0';
        return true;
    }
};
}
extern "C" bool vessel_visit_fields(JSContext *c,JSValue fields,void *state,VesselAppendField *append) {
    if(!JS_IsArray(fields))return false;
    HandleScope scope(c->vm);
    TryCatch caught(c->vm);
    auto ctx=c->current();
    auto array=raw(c,fields).As<v8::Array>();
    const auto n=array->Length();
    if(n>512)return false;
    for(uint32_t i=0;i<n;++i){
        HandleScope row(c->vm);
        Local<Value> pair,key,value;
        if(!array->Get(ctx,i).ToLocal(&pair)||!pair->IsArray()||
           !pair.As<v8::Array>()->Get(ctx,0u).ToLocal(&key)||
           !pair.As<v8::Array>()->Get(ctx,1u).ToLocal(&value)){
            if(caught.HasCaught())failed(c,caught);
            return false;
        }
        EncodedField k,v;
        if(!key->IsString()||!value->IsString()||
           !k.encode(c->vm,key.As<String>(),1024)||
           !v.encode(c->vm,value.As<String>(),65536)||
           !append(state,k.bytes,k.size,v.bytes,v.size))return false;
    }
    return true;
}
