// Use local handles while visiting field pairs. C still owns parsing,
// limits, validation, reserved names and the final bytes on the wire.
#ifdef __cplusplus
extern "C" {
#endif
typedef bool VesselAppendField(void *, const char *, size_t, const char *, size_t);
bool vessel_append_pair(JSContext *, JSValue, uint32_t, const char *, const char *);
bool vessel_visit_fields(JSContext *, JSValue, void *, VesselAppendField *);
#ifdef __cplusplus
}
#endif
