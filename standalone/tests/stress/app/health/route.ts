import { setTimeout as wait } from 'node:timers/promises'

const counts = new Map<string,number>()
export async function GET(request:Request) {
  const args = new URL(request.url).searchParams
  if (args.has('stats')) return Response.json({count: counts.get(args.get('stats')!) ?? 0})
  if (args.has('throw')) throw Error('PRIVATE-BLESS-FAILURE')
  if (args.has('wait')) await wait(Number(args.get('wait')), undefined, { signal:request.signal })
  if (args.has('spin')) {
    // A bounded, deliberately long synchronous turn. The VM should interrupt it.
    const stop = performance.now() + 3500
    while (performance.now() < stop) { /* intentionally busy */ }
    return new Response('missed deadline')
  }
  if (args.has('stream')) {
    const key=args.get('stream')!
    let i=0
    return new Response(new ReadableStream<Uint8Array>({
      pull(controller) {
        if (i>=384) { controller.close(); return }
        controller.enqueue(new Uint8Array(65536).fill(i++ % 251))
        counts.set(key,i)
      },
      cancel() { counts.set(key,-1) }
    }),{headers:{'content-type':'application/octet-stream'}})
  }
  if (args.has('chunkFail') || args.has('chunkWait')) {
    return new Response(new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(new TextEncoder().encode('first'))
        if (args.has('chunkWait')) return
        await wait(100)
        controller.error(new Error('PRIVATE-BLESS-STREAM'))
      }
    }))
  }
  if (args.has('compress')) return new Response('snow ❄ '.repeat(4000))
  if (args.has('empty')) return new Response(null,{status:204})
  return Response.json({ok:true, cookie:request.headers.get('cookie'), id:crypto.randomUUID()})
}

export async function POST(request:Request) {
  const payload=new Uint8Array(await request.arrayBuffer())
  return new Response(payload,{headers:{'content-type':'application/octet-stream'}})
}
