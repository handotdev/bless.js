import type { LoadContext, PageProps } from 'blessjs'

export const cache = { seconds: 2 } as const

export async function load({request,headers}:LoadContext) {
  const url = new URL(request.url)
  const id = crypto.randomUUID()
  if (url.searchParams.has('vary')) headers.set('Set-Cookie','nonce='+id+'; HttpOnly')
  let ticket = ''
  if (url.searchParams.has('wait')) {
    const res = await fetch(process.env.BLESS_TEST_ORACLE + '/' + url.searchParams.get('wait'), { signal: request.signal })
    if (!res.ok) throw Error('unable to load the test ticket')
    ticket = await res.text()
  }
  return { id, ticket, cookie:request.headers.get('cookie'), custom:request.headers.get('x-tag'), auth:request.headers.get('authorization') }
}
export default function Home({data}:PageProps<typeof load>) {
  return <main>{data.id} {data.ticket}</main>
}
