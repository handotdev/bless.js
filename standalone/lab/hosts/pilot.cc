// Smallest V8 link trial. No Node or Deno bindings or executable.
#include <cstdio>
#include <cstring>
#include <v8.h>
extern "C" v8::Platform* v8__Platform__NewDefaultPlatform(int, bool);
extern "C" void v8__Platform__DELETE(v8::Platform*);

static int run(v8::Isolate* isolate){
    v8::Isolate::Scope entered(isolate);
    v8::HandleScope scope(isolate);
    auto ctx = v8::Context::New(isolate);
    v8::Context::Scope use(ctx);
    isolate->SetMicrotasksPolicy(v8::MicrotasksPolicy::kExplicit);
    v8::TryCatch catcher(isolate);
    auto text=v8::String::NewFromUtf8Literal(isolate,
        "Promise.resolve('React ♡🚲').then(x=>globalThis.output=x+' '+(typeof process))");
    v8::Local<v8::Script> script;
    if (!v8::Script::Compile(ctx,text).ToLocal(&script) || script->Run(ctx).IsEmpty()) return 3;
    isolate->PerformMicrotaskCheckpoint();
    v8::Local<v8::Value> out;
    if (!ctx->Global()->Get(ctx,v8::String::NewFromUtf8Literal(isolate,"output")).ToLocal(&out)) return 4;
    v8::String::Utf8Value utf(isolate,out);
    if (!*utf) return 5;
    std::printf("%s %s\n",v8::V8::GetVersion(),*utf);
    return std::strcmp(*utf,"React ♡🚲 undefined")?6:0;
}
int main(){
    v8::Platform* platform=v8__Platform__NewDefaultPlatform(2,false);
    v8::V8::InitializePlatform(platform);
    if (!v8::V8::Initialize()) return 1;
    int result=2;
    {
        v8::Isolate::CreateParams params;
        params.array_buffer_allocator=v8::ArrayBuffer::Allocator::NewDefaultAllocator();
        v8::Isolate* isolate=v8::Isolate::New(params);
        if (isolate) {result=run(isolate);isolate->Dispose();}
        delete params.array_buffer_allocator;
    }
    v8::V8::Dispose();
    v8::V8::DisposePlatform();
    v8__Platform__DELETE(platform);
    return result;
}
