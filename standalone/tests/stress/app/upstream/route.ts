// The driver creates a private, short-lived CA and a loopback-only test
// service. No request parameter selects an arbitrary host, port or scheme.
export async function GET(request:Request) {
  const args=new URL(request.url).searchParams
  const port=process.env.BLESS_TLS_TEST_PORT
  if (!port || !/^\d+$/.test(port)) return new Response(null,{status:404})
  const host=args.has('wrong')?'127.0.0.1':'localhost'
  const path=args.has('hold')?'hold':args.has('redirect')?'redirect':'echo'
  const key=args.get('key')??'x'
  try {
    const upstream=await fetch('https://'+host+':'+port+'/'+path+'#ignored',{
      method:'POST',
      signal:request.signal,
      redirect:args.has('reject')?'error':'manual',
      headers:{'X-Ticket':key,'Content-Type':'text/plain'},
      body:'snow ❄ '+key
    })
    return Response.json({status:upstream.status,body:await upstream.text(),tokens:upstream.headers.getSetCookie()})
  } catch { return Response.json({error:'transport'},{status:502}) }
}
