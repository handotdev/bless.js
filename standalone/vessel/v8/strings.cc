// Encode directly into the buffer owned by JS_FreeCString. Lengths reflect
// bytes, not code points. Invalid surrogates follow V8 Utf8Value semantics.
const char *JS_ToCStringLen(JSContext *c,size_t *size,JSValue v){
    HandleScope scope(c->vm);
    TryCatch caught(c->vm);
    Local<String> s;
    if(!raw(c,v)->ToString(c->current()).ToLocal(&s)){failed(c,caught);return nullptr;}
    const auto n=s->Utf8Length(c->vm);
    auto *out=static_cast<char *>(std::malloc(n+1));
    if(!out){JS_ThrowOutOfMemory(c);return nullptr;}
    size_t done=0;
    if(s->WriteUtf8(c->vm,out,n,String::WriteFlags::kReplaceInvalidUtf8,&done)!=n||
       done!=static_cast<size_t>(s->Length())){
        std::free(out);
        JS_ThrowTypeError(c,"Cannot encode UTF-8");
        return nullptr;
    }
    out[n]=0;
    if(size)*size=n;
    return out;
}
