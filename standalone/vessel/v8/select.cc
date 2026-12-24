// The common case is the integer request id supplied by the worker itself.
// Keep the checked adapter for other values, including ids above UINT32_MAX.
extern "C" void vessel_executing(JSContext *, uint32_t);
static void vessel_select(const v8::FunctionCallbackInfo<Value>& args) {
    if(args.Length()!=1||!args[0]->IsUint32())return callback(args);
    auto *c=static_cast<JSContext *>(args.GetIsolate()->GetData(0));
    vessel_executing(c,args[0].As<v8::Uint32>()->Value());
}
