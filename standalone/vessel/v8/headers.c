// The wire policy below is shared across fetch requests and HTTP replies.
struct fields {
    struct buffer *output;
    bool outbound;
};
static bool write_field(void *context,const char *name,size_t nk,const char *value,size_t nv) {
    struct fields *state=context;
    struct buffer *b=state->output;
    if(!allowed(name,value,nk,nv))return false;
    if(transport(name))return true;
    if(state->outbound&&(!strcasecmp(name,"host")||!strcasecmp(name,"accept-encoding")||
        !strcasecmp(name,"expect")))return true;
    return append(b,name,nk)&&put(b,": ")&&append(b,value,nv)&&put(b,"\r\n")&&b->size<=MAX_HEADERS;
}
bool headers(JSContext *ctx, struct buffer *b, JSValueConst pairs, bool outbound) {
    struct fields state={b,outbound};
    return vessel_visit_fields(ctx,pairs,&state,write_field);
}
