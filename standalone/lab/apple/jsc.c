// Diagnostic only. Use the copy of JavaScriptCore installed by macOS.
// This file does not participate in any Bless application or production link.
#include <JavaScriptCore/JavaScript.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static JSValueRef now(JSContextRef ctx, JSObjectRef function, JSObjectRef receiver,
                      size_t argc, const JSValueRef argv[], JSValueRef *exception) {
    (void)function; (void)receiver; (void)argc; (void)argv; (void)exception;
    struct timespec t;
    if (clock_gettime(CLOCK_MONOTONIC, &t)) exit(14);
    return JSValueMakeNumber(ctx, t.tv_sec*1000.0 + t.tv_nsec/1000000.0);
}

static int emit(FILE *out, JSContextRef ctx, JSValueRef value) {
    if (!value) return 1;
    JSStringRef text = JSValueToStringCopy(ctx, value, NULL);
    if (!text) return 1;
    const size_t limit = JSStringGetMaximumUTF8CStringSize(text);
    char *bytes = malloc(limit);
    const size_t written = bytes ? JSStringGetUTF8CString(text, bytes, limit) : 0;
    int failed = written < 2 || fwrite(bytes, 1, written-1, out)!=written-1 || fflush(out);
    free(bytes);
    JSStringRelease(text);
    return failed;
}

int main(void) {
    const size_t limit = 16u<<20;
    char *bytes = malloc(limit+1);
    if (!bytes) return 2;
    size_t n = fread(bytes, 1, limit, stdin);
    if (!n || ferror(stdin) || !feof(stdin) || memchr(bytes, 0, n)) { free(bytes); return 3; }
    bytes[n] = 0;
    JSStringRef source = JSStringCreateWithUTF8CString(bytes);
    free(bytes);
    if (!source) return 4;
    JSGlobalContextRef ctx = JSGlobalContextCreate(NULL);
    if (!ctx) { JSStringRelease(source); return 5; }
    JSObjectRef global = JSContextGetGlobalObject(ctx);
    JSStringRef clockKey = JSStringCreateWithUTF8CString("__clock");
    JSStringRef resultKey = JSStringCreateWithUTF8CString("__result");
    JSValueRef error = NULL;
    int status = 1;
    JSObjectSetProperty(ctx, global, clockKey, JSObjectMakeFunctionWithCallback(ctx, clockKey, now),
                        kJSPropertyAttributeNone, &error);
    if (error || !JSEvaluateScript(ctx, source, NULL, NULL, 1, &error)) goto done;
    // The trial uses promises with no external IO. Require completion before
    // accepting the report. There is no timer emulation or HTTP service here.
    JSValueRef result = JSObjectGetProperty(ctx, global, resultKey, &error);
    if (!error && result && JSValueIsString(ctx, result)) status = emit(stdout, ctx, result);
    else if (!error) fputs("No result after the promise chain\n", stderr);
done:
    if (error) emit(stderr, ctx, error);
    JSStringRelease(clockKey);
    JSStringRelease(resultKey);
    JSStringRelease(source);
    JSGlobalContextRelease(ctx);
    return status;
}
