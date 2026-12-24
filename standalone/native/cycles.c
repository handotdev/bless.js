// Test harness for the worker boundary. None of this file is linked into
// the release executable. Keep QuickJS runtime assertions enabled here.
#include "engine.h"
#include <assert.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

extern int32_t bless_start(uint64_t);
extern int32_t bless_submit(uint64_t, uint64_t, uint64_t, uint64_t, const uint8_t *, size_t, const uint8_t *, size_t);
extern void bless_stop(void);
extern uint64_t bless_pick(void), bless_length(void);
extern int32_t bless_kind(void), bless_take(uint8_t *, size_t);
extern void bless_release(void), bless_cancel(uint64_t, uint64_t);
static struct item program;
struct item item_at(uint64_t key) {
    assert(key==PROGRAM);
    return program;
}
uint32_t bless_checksum(void) { return 0; }

static void send_one(int worker, int key, const char *id, const char *path) {
    char head[1024];
    int n=snprintf(head,sizeof head,"GET %s HTTP/1.1\r\nHost: localhost\r\nX-Bless-Route: %s\r\n\r\n",path,id);
    assert(n>0 && n<(int)sizeof head);
    assert(bless_submit(worker,key,key,512,(uint8_t *)head,n,NULL,0)==0);
}
static int receive_one(int fd) {
    struct pollfd p={.fd=fd,.events=POLLIN};
    assert(poll(&p,1,6000)==1);
    int key=(int)bless_pick();
    assert(key>0 && bless_kind()==DONE);
    size_t n=bless_length();
    uint8_t *bytes=calloc(n+1,1);
    assert(bytes && bless_take(bytes,n)==0);
    const char *text=(const char *)bytes;
    if (key==2 || key==3 || key==4) assert(!strncmp(text,"HTTP/1.1 500 ",13));
    else assert(!strncmp(text,"HTTP/1.1 200 ",13));
    assert(!strstr(text,"PRIVATE-BLESS"));
    if (key>=10 && key<50) assert(strstr(text,"<main>"));
    if (key==100) assert(strstr(text,"\"ok\":true"));
    free(bytes);
    bless_release();
    return key;
}

int main(int argc, char **argv) {
    assert(argc==5);
    const size_t cap=4*1024*1024;
    uint8_t *source=calloc(cap+1,1);
    assert(source);
    size_t n=fread(source,1,cap,stdin);
    assert(n>0 && n<cap && feof(stdin));
    program=(struct item){source,n};
    int requests=0;
    for(int cycle=0;cycle<24;cycle++) {
        int workers=cycle%2 ? 4 : 1;
        int fd=bless_start(workers);
        assert(fd>=0);
        for(int i=0;i<40;i++) send_one(i%workers,i+10,argv[1],"/?page=shared");
        bool seen[40]={false};
        for(int i=0;i<40;i++) {
            int item=receive_one(fd)-10;
            assert(item>=0 && item<40 && !seen[item]);
            seen[item]=true;
        }
        send_one(0,2,argv[3],"/throws"); assert(receive_one(fd)==2);
        send_one(0,3,argv[4],"/problem"); assert(receive_one(fd)==3);
        send_one(0,4,argv[2],"/health?throw"); assert(receive_one(fd)==4);
        for(int i=0;i<32;i++) {
            send_one(i%workers,i+200,argv[2],"/health?wait=60000");
            bless_cancel(i%workers,i+200);
        }
        send_one(0,100,argv[2],"/health"); assert(receive_one(fd)==100);
        send_one(0,101,argv[2],"/health?wait=60000");
        requests+=77;
        bless_stop();
    }
    free(source);
    printf("Passed 24 start/stop cycles, 60 VM lifetimes, %d submitted requests including 768 explicit cancellations and 72 application errors.\n",requests);
    return 0;
}
