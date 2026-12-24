// Arguments are valid for the duration of the native callback. Keeping them
// as Local values avoids creating a persistent root for each header, status
// and clock sample. JS_DupValue is the only escape and promotes the argument.
struct CallbackInputs {
    static constexpr int capacity=8;
    Local<Value> inputs[capacity];
    LabHandle local[capacity];
    JSValue values[MaxArgs];
    int count;
    JSContext *c;
    CallbackInputs(JSContext *state,const v8::FunctionCallbackInfo<Value>& args):
        count(args.Length()),c(state){
        for(int i=0;i<count;++i){
            auto value=args[i];
            if(i>=capacity||value->IsNull()||value->IsUndefined()){
                values[i]=wrap(c,value);
                continue;
            }
            inputs[i]=value;
            auto &v=local[i];
            v.owner=c;
            v.borrowed=&inputs[i];
            v.number=value->IsNumber();v.string=value->IsString();v.object=value->IsObject();
            v.array=value->IsArray();v.function=value->IsFunction();
            values[i]=&v;
        }
    }
    ~CallbackInputs(){
        for(int i=0;i<count;++i){
            if(i<capacity&&values[i]==&local[i])std::free(local[i].bytes);
            else JS_FreeValue(c,values[i]);
        }
    }
};
