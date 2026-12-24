// Private experiment for the existing Bless C bridge. Expose only the
// operations actually used by engine/*.c. This is not a QuickJS header or ABI.
// One context per worker. A returned handle is owned by the caller. Function
// arguments are borrowed. A setter consumes its value, including on failure.
#pragma once
#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>

#ifdef __cplusplus
extern "C" {
#endif
typedef struct LabState JSRuntime;
typedef struct LabState JSContext;
typedef struct LabHandle *JSValue;
typedef JSValue JSValueConst;
typedef JSValue JSCFunction(JSContext *, JSValue, int, JSValue *);
typedef int LabInterrupt(JSContext *, void *);
typedef struct {size_t memory_used_size,malloc_size;} JSMemoryUsage;

extern struct LabHandle lab_null,lab_exception;
#define JS_NULL (&lab_null)
#define JS_EXCEPTION (&lab_exception)
#define JS_UNDEFINED ((JSValue)0)
#define JS_EVAL_TYPE_GLOBAL 0

static inline bool JS_IsUndefined(JSValue v){return !v;}
static inline bool JS_IsNull(JSValue v){return v==JS_NULL;}
static inline bool JS_IsException(JSValue v){return v==JS_EXCEPTION;}
bool JS_IsNumber(JSValue);
bool JS_IsString(JSValue);
bool JS_IsArray(JSValue);
bool JS_IsObject(JSValue);
bool JS_IsFunction(JSContext *,JSValue);
JSValue JS_DupValue(JSContext *,JSValue);
void JS_FreeValue(JSContext *,JSValue);

JSRuntime *JS_NewRuntime(void);
void JS_SetMemoryLimit(JSRuntime *,size_t);
void JS_SetMaxStackSize(JSRuntime *,size_t);
void JS_SetCanBlock(JSRuntime *,bool);
void JS_SetInterruptHandler(JSRuntime *,LabInterrupt *,void *);
JSContext *JS_NewContext(JSRuntime *);
void JS_SetContextOpaque(JSContext *,void *);
void *JS_GetContextOpaque(JSContext *);
void JS_FreeContext(JSContext *);
void JS_FreeRuntime(JSRuntime *);
void JS_ComputeMemoryUsage(JSRuntime *,JSMemoryUsage *);
bool JS_IsJobPending(JSRuntime *);
int JS_ExecutePendingJob(JSRuntime *,JSContext **);

bool JS_HasException(JSContext *);
JSValue JS_GetException(JSContext *);
JSValue JS_Throw(JSContext *,JSValue);
JSValue JS_ThrowTypeError(JSContext *,const char *,...);
JSValue JS_ThrowRangeError(JSContext *,const char *,...);
JSValue JS_ThrowPlainError(JSContext *,const char *,...);
JSValue JS_ThrowOutOfMemory(JSContext *);
JSValue JS_Eval(JSContext *,const char *,size_t,const char *,int);
JSValue JS_Call(JSContext *,JSValue,JSValue,int,JSValue *);
JSValue JS_NewCFunction(JSContext *,JSCFunction *,const char *,int);
JSValue JS_GetGlobalObject(JSContext *);

JSValue JS_NewBool(JSContext *,bool);
JSValue JS_NewFloat64(JSContext *,double);
JSValue JS_NewInt32(JSContext *,int32_t);
JSValue JS_NewInt64(JSContext *,int64_t);
JSValue JS_NewString(JSContext *,const char *);
JSValue JS_NewStringLen(JSContext *,const char *,size_t);
JSValue JS_NewUint8ArrayCopy(JSContext *,const uint8_t *,size_t);
JSValue JS_NewArray(JSContext *);
JSValue JS_NewObject(JSContext *);
JSValue JS_NewObjectProto(JSContext *,JSValue);
JSValue JS_GetPropertyStr(JSContext *,JSValue,const char *);
JSValue JS_GetPropertyUint32(JSContext *,JSValue,uint32_t);
int JS_SetPropertyStr(JSContext *,JSValue,const char *,JSValue);
int JS_SetPropertyUint32(JSContext *,JSValue,uint32_t,JSValue);
int JS_GetLength(JSContext *,JSValue,int64_t *);
uint8_t *JS_GetUint8Array(JSContext *,size_t *,JSValue);
const char *JS_ToCString(JSContext *,JSValue);
const char *JS_ToCStringLen(JSContext *,size_t *,JSValue);
void JS_FreeCString(JSContext *,const char *);
int JS_ToInt64(JSContext *,int64_t *,JSValue);
int JS_ToFloat64(JSContext *,double *,JSValue);
int JS_ToInt32(JSContext *,int32_t *,JSValue);
int JS_ToIndex(JSContext *,uint64_t *,JSValue);
#ifdef __cplusplus
}
#endif
