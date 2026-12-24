// Materialize only the chosen runtime features over the common listener.
// Every replacement is checked to flag drift in the shared sources.
import {replace} from './shared.mjs'
const select={
  vector:['file'],direct:['reply'],mapped:['file','reply'],
  paths:['path'],prefix:['head'],parser:['path','head'],
  wired:['path','head','file','reply']
}
export const transports=Object.keys(select)
export function transport(variant,code,bridge,read,recipe){
  const options=select[variant]??[]
  const has=key=>options.includes(key)
  let server=code['transport.blood'],asset=code['static.blood']
  if(has('file')||has('reply')){
    bridge['queue.c']+='\n'+read('write.c')
    recipe=replace(recipe,'"bless_release"]','"bless_release", "vessel_write_reply", "vessel_write_file"]')
    code['embedded.blood']=replace(code['embedded.blood'],'    fn release()',
      '    fn write_reply(fd: i32) -> i64 = "vessel_write_reply"\n'+
      '    fn write_file(fd: i32, id: u64, offset: u64, amount: u64, prefix: [u8]) -> i64 = "vessel_write_file"\n'+
      '    fn release()')
  }
  if(has('file')){
    asset=replace(asset,/pub fn next_block\([^]*?(?=\/\/ Match the renderer)/,read('file.blood')+'\n')
    asset=replace(asset,'        if !next_block(mut c) { return false }\n','')
    server=replace(server,'c.phase != WAIT && c.to_client.len() > 0','c.phase != WAIT && (c.to_client.len() > 0 || c.asset != 0)')
    server=replace(server,/        if c.asset != 0 \{\n            if !next_block[^]*?            continue\n        \}\n/,'')
    server=replace(server,'        if c.to_client.len() > 0 {\n            if !send(',
      '        if c.asset != 0 {\n'+
      '            if !send_file(mut c) { return false }\n'+
      '            if c.asset != 0 { return true }\n'+
      '        } else if c.to_client.len() > 0 {\n            if !send(')
  }
  if(has('reply')){
    server=replace(server,/    let n = Embedded.length\(\)[^]*?(?=    c.deadline = now)/,read('reply.blood'))
  }
  if(has('path')){
    code['routes.blood']=replace(code['routes.blood'],'pub fn pathname(target: str)',
      read('path.blood')+'\npriv fn decoded_pathname(target: str)')
    let http=code['http.blood']
    http=replace(http,'    send.push_bytes(bytes[0..last])\n    send.push_str(" HTTP/1.1\\r\\n")',
      '    let forward = req.id != "__assets" && req.id != "__public"\n'+
      '    if forward { send.push_bytes(bytes[0..last]); send.push_str(" HTTP/1.1\\r\\n") }')
    http=replace(http,'equal(name, "accept-encoding") && routes.files.contains_str(req.path)',
      '!forward && equal(name, "accept-encoding")')
    http=replace(http,'if copy { send.push_bytes','if forward && copy { send.push_bytes')
    http=replace(http,'    if req.close { send.push_str','    if !forward { return req }\n    if req.close { send.push_str')
    code['http.blood']=http
    asset=replace(asset,'    let value = std.bytes.to_str(raw) ?? ""',
      '    if std.bytes.find_byte2(raw, 0, raw.len, \'g\', \'G\') == raw.len { return false }\n    let value = std.bytes.to_str(raw) ?? ""')
  }
  if(has('head')){
    asset=replace(asset,'    media: str,\n    cache: str,','    identity: str,\n    encoded: str,')
    asset=replace(asset,'pub fn load_routes()',read('prefix.blood')+'\npub fn load_routes()')
    asset=replace(asset,'                media: fields[4].clone(), cache: fields[5].clone(), raw: id, zipped: zipped,',
      '                identity: asset_header(fields[4], fields[5], id, zipped > 0, false),\n'+
      '                encoded: if zipped > 0 { asset_header(fields[4], fields[5], zipped, true, true) } else { "" },\n'+
      '                raw: id, zipped: zipped,')
    asset=replace(asset,/    c.to_client.push_str\("HTTP\/1\.1 200 OK[^]*?(?=    if !c.request.head_only)/,
      '    if compressed { c.to_client.push_str(file.encoded) }\n'+
      '    else { c.to_client.push_str(file.identity) }\n'+
      '    if c.request.close { c.to_client.push_str("Connection: close\\r\\n") }\n'+
      '    c.to_client.push_str("\\r\\n")\n'+
      '    let item = if compressed { file.zipped } else { file.raw }\n')
  }
  let loop=code['server.blood']
  loop=replace(loop,'listener: std.os.Fd, now: u64)','listener: std.os.Fd, now: u64, limit: u64)')
  loop=replace(loop,'for _ in 0..64 {','for _ in 0..limit {')
  loop=replace(loop,'accept_ready(mut server, mut p, listener, now)','accept_ready(mut server, mut p, listener, now, 64)')
  loop=replace(loop,'priv fn dispatch_event(',read('drain.blood')+'\npriv fn dispatch_event(')
  loop=replace(loop,'server.stop_after = now + 2000000000',
    'server.stop_after = now + 2000000000\n                admit_pending(mut runtime, mut server, mut p, listener, now)')
  code['server.blood']=loop
  code['transport.blood']=server+'\n'+read('pending.blood')
  code['static.blood']=asset
  return recipe
}
