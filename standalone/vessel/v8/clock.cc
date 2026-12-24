// Clock samples are synchronous scalars. Return them directly so the timer
// used for each instrumentation point never needs a persistent V8 root.
extern "C" double monotonic_ms(void);
static void vessel_now(const v8::FunctionCallbackInfo<Value>& args) {
    if(args.Length()>MaxArgs){
        args.GetIsolate()->ThrowException(v8::Exception::TypeError(
            String::NewFromUtf8Literal(args.GetIsolate(),"Invalid native callback")));
        return;
    }
    args.GetReturnValue().Set(monotonic_ms());
}
