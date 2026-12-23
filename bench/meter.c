// Darwin process-tree snapshots, restricted to a PID supplied by the harness.
// Build once before measurements. No polling inside a timed HTTP block.
#include <libproc.h>
#include <mach/mach_time.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/proc_info.h>

static double to_ms;

static void collect(pid_t pid, int depth) {
    if (depth > 64) exit(2);
    struct proc_taskinfo task;
    if (proc_pidinfo(pid, PROC_PIDTASKINFO, 0, &task, sizeof(task)) != sizeof(task)) {
        perror("proc_pidinfo");
        exit(2);
    }
    struct proc_fdinfo fds[2048];
    int fd_bytes = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, fds, sizeof(fds));
    int open_fds = (fd_bytes <= 0 || fd_bytes == sizeof(fds)) ? -1 : (int)(fd_bytes / sizeof(fds[0]));
    printf("%d %.6f %llu %d\n", pid,
        (task.pti_total_user + task.pti_total_system) * to_ms,
        (unsigned long long)task.pti_resident_size, open_fds);
    pid_t children[512];
    int n = proc_listchildpids(pid, children, sizeof(children));
    if (n < 0 || n >= 512) exit(2);
    for (int i = 0; i < n; ++i) {
        if (children[i] > 0) collect(children[i], depth + 1);
    }
}

int main(int argc, char **argv) {
    if (argc != 2 || atoi(argv[1]) <= 0) return 2;
    mach_timebase_info_data_t scale;
    if (mach_timebase_info(&scale) != KERN_SUCCESS) return 2;
    to_ms = (double)scale.numer / scale.denom / 1e6;
    collect(atoi(argv[1]), 0);
    return 0;
}
