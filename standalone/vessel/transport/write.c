// No socket state here. Blood chooses the file, byte range and headers,
// and owns accounting, backpressure and the next event. Both slices are
// valid for this syscall only. No app path or external descriptor is opened.
#include <sys/uio.h>
static int64_t vessel_sent(ssize_t n) {
    if(n>0)return (int64_t)n;
    if(n<0&&(errno==EAGAIN||errno==EWOULDBLOCK||errno==EINTR))return 0;
    return -1;
}
int64_t vessel_write_file(int32_t fd,uint64_t id,uint64_t offset,uint64_t bytes,
                          const uint8_t *prefix,size_t n) {
    struct item file=item_at(id);
    if(id<4||!file.data||offset>file.size||bytes>file.size-offset||bytes>32768||n>MAX_HEADERS)return -1;
    struct iovec vec[2];
    int count=0;
    if(n)vec[count++]=(struct iovec){(void *)prefix,n};
    if(bytes)vec[count++]=(struct iovec){(void *)(file.data+offset),(size_t)bytes};
    return count?vessel_sent(writev(fd,vec,count)):0;
}
// The dequeued reply is pinned until Blood releases it. A short write
// returns the byte count so Blood can retain the rest before releasing it.
int64_t vessel_write_reply(int32_t fd) {
    if(!current||current->kind==DROP)return -1;
    if(!current->bytes.size)return 0;
    return vessel_sent(write(fd,current->bytes.data,current->bytes.size));
}
