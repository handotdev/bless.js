extern "C" size_t vessel_measure_utf8(JSContext *c, JSValue v) {
    HandleScope scope(c->vm);
    auto value=raw(c,v);
    return value->IsString()?value.As<String>()->Utf8Length(c->vm):SIZE_MAX;
}
extern "C" bool vessel_write_utf8(JSContext *c, JSValue v, uint8_t *out, size_t n) {
    HandleScope scope(c->vm);
    auto value=raw(c,v);
    if(!value->IsString())return false;
    auto s=value.As<String>();
    size_t units=0;
    return s->WriteUtf8(c->vm,reinterpret_cast<char *>(out),n,
             String::WriteFlags::kReplaceInvalidUtf8,&units)==n &&
           units==static_cast<size_t>(s->Length());
}
