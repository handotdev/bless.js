// This is test-driver code. Docker's internal networks do not publish on
// desktop loopback. The browser and its ticket service therefore reach an
// isolated network namespace through the driver's stdin/stdout. No code or
// files from the test driver enter the application container.
import net from 'node:net'
import {once} from 'node:events'

export async function bridge(input, output, client, receivePort, connectPort) {
  const sockets = new Map()
  const empty = Buffer.alloc(0)
  let sequence = client ? 1 : 2, backlog = empty, done = false
  function frame(type,id,content = empty) {
    if (done) return
    const head = Buffer.alloc(9)
    head[0]=type
    head.writeUInt32LE(id,1)
    head.writeUInt32LE(content.length,5)
    if (!output.write(Buffer.concat([head,content]))) {
      for (const socket of sockets.values()) socket.pause()
    }
  }
  output.on('drain',()=>{ for (const socket of sockets.values()) socket.resume() })
  function watch(socket,id) {
    sockets.set(id,socket)
    socket.on('data',data=>frame(2,id,data))
    socket.on('error',()=>socket.destroy())
    socket.on('close',()=>{ if(sockets.delete(id)) frame(3,id) })
  }
  const server = net.createServer(socket=>{
    const id=sequence
    sequence+=2
    frame(1,id)
    watch(socket,id)
  })
  function stop() {
    if (done) return
    // Some docker run -i versions keep stdin open after the writer closes.
    if (client) frame(4,0)
    done=true
    server.close()
    for (const socket of sockets.values()) socket.destroy()
    output.end()
  }
  input.on('end',stop)
  input.on('data',data=>{
    backlog = backlog.length ? Buffer.concat([backlog,data]) : data
    while (backlog.length>=9) {
      const type=backlog[0], id=backlog.readUInt32LE(1), n=backlog.readUInt32LE(5)
      if (backlog.length<9+n) return
      if (type===4) {
        stop()
        input.pause()
        return
      } else if (type===1) {
        if (connectPort) watch(net.connect(connectPort,'127.0.0.1'),id)
        else frame(3,id)
      } else if(type===2) sockets.get(id)?.write(backlog.subarray(9,9+n))
      else if(type===3) {
        // Drain the writes, then close even if an HTTP peer tries to keep
        // its half of the connection alive after a cancelled request.
        sockets.get(id)?.destroySoon()
        sockets.delete(id)
      }
      backlog=backlog.subarray(9+n)
    }
  })
  server.listen(receivePort,'127.0.0.1')
  await once(server,'listening')
  return {port:server.address().port,stop}
}

if (process.env.BLESS_TEST_RELAY === 'inside') {
  await bridge(process.stdin,process.stdout,false,9001,8080)
  process.stderr.write('DRIVER READY\n')
}
