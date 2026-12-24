// The argument is a string borrowed for this synchronous callback. An
// invalid value yields SIZE_MAX. Length excludes the trailing sentinel.
#ifdef __cplusplus
extern "C" {
#endif
size_t vessel_measure_utf8(JSContext *, JSValue);
bool vessel_write_utf8(JSContext *, JSValue, uint8_t *, size_t);
#ifdef __cplusplus
}
#endif
