// Append plain text straight into the final wire message. Only the worker
// touches this allocation until finish() transfers ownership to the queue.
// Compression and byte arrays continue through the ordinary response path.
static bool complete_text(JSContext *ctx, struct buffer *b, JSValue value, bool head) {
    const size_t n=vessel_measure_utf8(ctx,value);
    if(n==SIZE_MAX || !format(b,"Content-Length: %zu\r\n\r\n",n))return false;
    if(head||!n)return true;
    if(b->size>MAX_BYTES || n>MAX_BYTES-b->size)return false;
    const size_t end=b->size+n;
    if(b->capacity<end+1) {
        void *copy=realloc(b->data,end+1);
        if(!copy)return false;
        b->data=copy;
        b->capacity=end+1;
    }
    if(!vessel_write_utf8(ctx,value,b->data+b->size,n))return false;
    b->size=end;
    b->data[end]=0;
    return true;
}
