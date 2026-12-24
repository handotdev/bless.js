// Apply after the existing permit implementation, before the Blood build.
// The render loop pops one inbound command, then runs its JS and microtasks.
// Snapshot demand while the mailbox mutex is already held. This is a hint,
// never a substitute for grant ownership or an indication of socket safety.
import {replace} from '../../vessel/shared.mjs'

export function policy(source) {
  source=replace(source,'enum { SLOTS = 512 };',[
    'static _Thread_local bool queued_work;',
    'enum { SLOTS = 512 };'
  ].join('\n'))
  source=replace(source,'        q->count--;',[
    '        q->count--;',
    '        if (q == mailbox) queued_work = q->count != 0;'
  ].join('\n'))
  return replace(source,'    struct permit *p=&permits[m->key%SLOTS];',[
    '    if (queued_work) { permit_count(DEFERRED); return; }',
    '    struct permit *p=&permits[m->key%SLOTS];'
  ].join('\n'))
}
