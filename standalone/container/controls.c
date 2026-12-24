// Negative controls for the local macOS restrictions. The verifier owns
// both tiny test files. No existing file contents are read or modified.
#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>
#include <errno.h>
#include <fcntl.h>
#include <spawn.h>

static int denied(int result) {
    return result==-1 && (errno==EPERM || errno==EACCES);
}

int main(int argc, char **argv) {
    if (argc!=4) return 1;
    int file=open(argv[1],O_RDWR);
    if (file<0) return 2;
    close(file);
    int r=open(argv[2],O_RDONLY);
    if (!denied(r)) return 3;
    int w=open(argv[3],O_CREAT|O_EXCL|O_WRONLY,0600);
    if (!denied(w)) return 4;
    pid_t child=fork();
    if (!child) _exit(0);
    if (!denied(child)) { if (child>0) waitpid(child,NULL,0); return 5; }
    char *args[]={"/usr/bin/true",NULL};
    char *env[]={NULL};
    int result=posix_spawn(&child,args[0],NULL,NULL,args,env);
    if (!result) waitpid(child,NULL,0);
    if (result!=EPERM && result!=EACCES) return 6;
    puts("Data file accessible, unrelated read and write denied, fork and spawn denied");
    return 0;
}
