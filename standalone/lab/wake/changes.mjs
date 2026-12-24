// Diagnostic builds only. The archive and verified source stay immutable.
import assert from 'node:assert/strict'
import {replace} from '../../vessel/shared.mjs'

export const kinds=['event','idle','combined']
export function transform(bridge,variant,target,read){
  assert(kinds.includes(variant))
  const idle=variant!=='event',event=variant!=='idle'
  let q=bridge['queue.c']
  const push='while (write(q->fd[1], "!", 1) < 0 && errno == EINTR) {}'
  const pop='while (read(q->fd[0], &wake, 1) < 0 && errno == EINTR) {}'
  if(idle){
    q=replace(q,'    pthread_mutex_t lock;',`    pthread_mutex_t lock;
    pthread_cond_t ready;
    bool sleeping, watching, posted;`)
    q=replace(q,'    q->max_depth = 0;',`    if (pthread_cond_init(&q->ready,NULL)) {
        close(q->fd[0]); close(q->fd[1]); return -1;
    }
    q->watching=q==&outgoing;
    q->sleeping=q->posted=false;
    q->max_depth = 0;`)
    q=replace(q,'            close(q->fd[0]); close(q->fd[1]); return -1;',
      '            pthread_cond_destroy(&q->ready);\n            close(q->fd[0]); close(q->fd[1]); return -1;')
    q=replace(q,'    while ((m=pop(q))) destroy_message(m);',
      '    while ((m=pop(q))) destroy_message(m);\n    pthread_cond_destroy(&q->ready);')
    q=replace(q,push,`if (q->sleeping) pthread_cond_signal(&q->ready);
        else if (q->watching) {
            ${push}
            q->posted=true;
        }`)
    q=replace(q,'char wake;\n            '+pop,`if (q->posted) {
                char wake;
                ${pop}
                q->posted=false;
            }`)
    q+='\n'+read('idle.c')
    bridge['engine.h']=replace(bridge['engine.h'],'struct message *next_message(void);',
      'struct message *next_message(void);\nvoid wait_incoming(struct engine *e, int fd, int timeout);')
    bridge['worker.c']=replace(bridge['worker.c'],'        fetch_wait(e,fd,timeout);',
      '        wait_incoming(e,fd,timeout);')
  }
  if(event){
    assert.equal(target,'linux-arm64')
    q=replace(q,'#include <unistd.h>','#include <unistd.h>\n#include <sys/eventfd.h>')
    q=replace(q,'    if (pipe(q->fd)) return -1;',`    const int fd=eventfd(0,EFD_NONBLOCK|EFD_CLOEXEC);
    if (fd<0) return -1;
    q->fd[0]=q->fd[1]=fd;`)
    q=replace(q,/    for \(int i=0; i<2; \+\+i\) \{\n        if \(fcntl\([^]*?    \}\n    return 0;/,'    return 0;')
    const closing='close(q->fd[0]); close(q->fd[1]);'
    assert.equal(q.split(closing).length,idle?3:2)
    q=q.replaceAll(closing,'close(q->fd[0]);')
    q=replace(q,push,'while (eventfd_write(q->fd[1], 1) < 0 && errno == EINTR) {}')
    q=replace(q,'char wake;','eventfd_t wake;')
    q=replace(q,pop,'while (eventfd_read(q->fd[0], &wake) < 0 && errno == EINTR) {}')
    assert(!q.includes('pipe(q->fd)')&&!q.includes('close(q->fd[1])'))
  }
  bridge['queue.c']=q
}
