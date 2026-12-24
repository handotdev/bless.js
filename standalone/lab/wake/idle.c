// Only one owner consumes an incoming queue. All transitions between
// running and waiting hold the same mutex as push and pop. The response
// queue is always polled by Blood and never enters this routine.
void wait_incoming(struct engine *e, int fd, int timeout) {
    struct queue *q=mailbox;
    pthread_mutex_lock(&q->lock);
    if (q->head || stopping()) {
        pthread_mutex_unlock(&q->lock);
        return;
    }
    if (!e->multi && timeout < 0) {
        // No I/O and no deadline. The native condition can wake the owner
        // without a pair of pipe syscalls, just like the startup barrier.
        q->sleeping=true;
        while (!q->head && !stopping()) pthread_cond_wait(&q->ready,&q->lock);
        q->sleeping=false;
        pthread_mutex_unlock(&q->lock);
        return;
    }
    // With timers or a curl handle the original poll remains responsible
    // for fairness. A producer arriving between unlock and poll posts one
    // persistent notification. pop clears it only on the final message.
    q->watching=true;
    pthread_mutex_unlock(&q->lock);
    fetch_wait(e,fd,timeout);
    pthread_mutex_lock(&q->lock);
    q->watching=false;
    pthread_mutex_unlock(&q->lock);
}
