// Checked edits of the generated native sources. Keep all queue limits,
// wakeups, worker settings, request handling, JS and compiler flags fixed.
import assert from 'node:assert/strict'
import {replace} from '../../vessel/shared.mjs'

const insert=(input,match,what)=>replace(input,match,what+'\n'+match)
export function includeWithdraw(definition){
  return replace(definition,'"vessel_write_file"]','"vessel_write_file", "vessel_withdraw"]')
}
export function apply(files,bridge,body) {
  let q=bridge['queue.c']
  q=insert(q,'static void *allocate(size_t n) {',body)
  q=insert(q,'    requested=(int)count;','    permit_begin();')
  q=insert(q,'    workers=0;','    permit_end();')
  q=replace(q,'uint64_t route_ns, const uint8_t *head,','uint64_t route_ns, int32_t fd, const uint8_t *head,')
  q=replace(q,'    return push(&incoming[index],msg) ? 0 : -1;', [
    '    permit_offer(key,fd);',
    '    if (push(&incoming[index],msg)) return 0;',
    '    vessel_withdraw(key);',
    '    return -1;'
  ].join('\n'))
  q=replace(q,'void bless_cancel(uint64_t index, uint64_t key) { wake_worker(index,CANCEL,key); }',[
    'void bless_cancel(uint64_t index, uint64_t key) {',
    '    vessel_withdraw(key);',
    '    wake_worker(index,CANCEL,key);',
    '}'
  ].join('\n'))
  q=insert(q,'    push(&outgoing,msg);','    permit_send(msg);')
  q=insert(q,'    return current ? current->key : 0;','    if (current) vessel_withdraw(current->key);')
  q=insert(q,'    if(!current->bytes.size)return 0;','    if(current->early)return (int64_t)current->early;')
  bridge['queue.c']=q
  bridge['engine.h']=replace(bridge['engine.h'],'    size_t head_len;','    size_t head_len, early;')

  let ffi=files['embedded.blood']
  ffi=replace(ffi,'route_ns: u64, head: [u8]','route_ns: u64, fd: i32, head: [u8]')
  ffi=insert(ffi,'    fn cancel(worker: u64, key: u64) = "bless_cancel"',[
    '    // Withdraw before timeout. A positive result means bytes already went out.',
    '    fn withdraw(key: u64) -> i32 = "vessel_withdraw"'
  ].join('\n'))
  ffi=replace(ffi,'// pick pins one immutable completion until release. Only the Blood event loop',
    '// Only the socket number is borrowed until pick, withdraw or cancel.\n'+
    '// pick pins one completion until release. Only the Blood event loop')
  files['embedded.blood']=ffi

  let transport=files['transport.blood']
  const submit='Embedded.submit(c.worker, c.key, c.route_ns, c.outbound,'
  assert.equal(transport.split(submit).length,3)
  transport=transport.replaceAll(submit,'Embedded.submit(c.worker, c.key, c.route_ns, c.browser, c.outbound,')
  transport=replace(transport,'pub fn timeout(mut c: Connection) needs { std.sys.Net } {',
    'pub fn timeout(mut c: Connection) needs { std.sys.Net, Embedded } {\n'+
    '    if c.pending && Embedded.withdraw(c.key) != 0 { return }')
  files['transport.blood']=transport
}
