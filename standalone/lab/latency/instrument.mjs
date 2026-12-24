import {replace} from '../../vessel/shared.mjs'

export function instrument(bridge,stages){
  let q=bridge['queue.c']
  const insert=(before,body)=>{q=replace(q,before,body+'\n'+before)}
  insert('static int open_queue(struct queue *q) {',stages)
  insert('    requested=(int)count;', '    stages_start(count);')
  insert('    workers=0;', '    stages_stop();')
  q=replace(q,'struct message *next_message(void) { return pop(mailbox); }',`struct message *next_message(void) {
    struct message *m=pop(mailbox);
    stages_in(m);
    return m;
}`)
  // The outgoing message's start field is unused by the release.
  insert('    push(&outgoing,msg);','    if (from_worker) msg->start=monotonic_ms();')
  insert('    return current ? current->key : 0;', '    if (current && from_listener) taken_at=vsl_ns(monotonic_ms());')
  q=replace(q,'    return vessel_sent(write(fd,current->bytes.data,current->bytes.size));',`    int64_t bytes=vessel_sent(write(fd,current->bytes.data,current->bytes.size));
    if (bytes>0 && (size_t)bytes==current->bytes.size) stages_out(current);
    return bytes;`)
  bridge['queue.c']=q
}
