import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { runAction } from '../packages/blessjs/src/action.mjs'
import { splitPage } from '../packages/blessjs/src/split.mjs'
import { exportSite } from '../packages/blessjs/src/export.mjs'
import { root, text } from './support.mjs'

const origin = 'https://shop.example'
const url = origin + '/records/blue?view=all'
const form = (body, headers = {origin}) => new Request(url, {
  method:'POST', headers, body:body ?? new URLSearchParams('track=a&track=b')
})

test('action bindings, helpers, server imports and re-exports are absent from client modules', () => {
  for (const declaration of [
    'export function action() { return mutate() }',
    'export const action = async () => mutate(), label = "Open"',
    'function save() { return mutate() }; export { save as action }',
    'export async function act\\u0069on() { return mutate() }'
  ]) {
    const input = `import { insert } from './records.server'
      import type { ActionContext } from 'blessjs'
      const mutate = () => insert('ACTION_PRIVATE')
      ${declaration}
      export const load = () => ({title:"Blue"})
      export default function Page({data}: PageProps<typeof load, typeof action>) {
        const action = () => 'local button'
        return <button>{action()} {data.title}</button>
      }`
    const split = splitPage(input)
    assert.deepEqual(split.exports,['action','load'])
    assert.doesNotMatch(split.code,/insert|mutate|\.server|ACTION_PRIVATE/)
    assert.match(split.code,/local button/)
    if (declaration.includes('label')) assert.match(split.code,/Open/)
  }
  assert.doesNotMatch(splitPage('export { submit as action } from "./form.server"').code,/form\.server/)
  for (const source of [
    'export const {action} = input',
    'export const action = 3',
    'export class action {}',
    'export function* action(){}',
    'export function action(){}; export default () => <button onClick={action}/>',
    'const a = () => 3; export {a as action, a as published}'
  ]) assert.throws(()=>splitPage(source), /[Aa]ction|server export/)
})

test('only a same-origin standard form can reach an action', async () => {
  let calls = 0
  const submit = request => runAction(()=>{ calls++ }, request, {}, { clear(){} })
  for (const headers of [
    {}, {origin:'null',referer:url}, {origin:'https://other.example'}, {origin:'http://shop.example'},
    {origin:'https://shop.example:8000'}, {referer:'https://elsewhere.example/'},
    {origin, 'sec-fetch-site':'cross-site'}, {'x-forwarded-host':'shop.example'}
  ]) await assert.rejects(submit(form(undefined,headers)),error=>error.status===403)
  for (const body of ['bad',new FormData(),new Blob(['{}'],{type:'application/json'})])
    await assert.rejects(submit(form(body)),error=>error.status===415)
  await assert.rejects(submit(form(new URLSearchParams('k=&'.repeat(4097)))),error=>error.status===413)
  assert.equal(calls,0)
  for (const headers of [{origin},{referer:url},{origin,'sec-fetch-site':'same-origin'}])
    assert.equal((await submit(form(undefined, headers))).headers.get('location'),'/records/blue?view=all')
  assert.equal(calls,3)
})

test('buffered forms match Fetch decoding and keep the original request readable', async () => {
  const headers = {origin, 'content-type':'application/x-www-form-urlencoded;charset=UTF-8'}
  const submit = async (bytes, buffered, overrides) => {
    const request = form(bytes,{...headers,...overrides})
    let fields
    await runAction(async context => {
      assert.equal(context.request,request)
      assert.equal(request.bodyUsed,false)
      assert.deepEqual(Buffer.from(await request.arrayBuffer()),bytes)
      fields = [...context.formData]
    }, request, {}, null, true, buffered ? bytes : undefined)
    return fields
  }
  for (const bytes of [
    Buffer.alloc(0), Buffer.from('title=A%2BB+%26+C&tag=a&tag=b&empty=&bare'),
    Buffer.from('?first=1&raw=東京&escaped=%F0%9F%8C%8A&broken=%E6%'),
    Buffer.from('\ufeffkey=value'), Buffer.from('\ufeff\ufeffkey=value'),
    Buffer.from([97,61,240,159,38,98,61,255]), Buffer.from('v=&'.repeat(4095)+'v=last')
  ]) assert.deepEqual(await submit(bytes,true),await submit(bytes,false))
  const bytes = Buffer.from('v=&'.repeat(4096)+'v=last')
  await assert.rejects(submit(bytes,true,{origin:'https://other.example'}),e=>e.status===403)
  await assert.rejects(submit(bytes,true,{'content-type':'text/plain'}),e=>e.status===415)
  await assert.rejects(submit(bytes,true),e=>e.status===413)
})

test('redirects keep cookies, clear stale loader values and never replay the write', async () => {
  let clears=0
  const submit=fn=>runAction(fn,form(),{ slug:'blue' },{clear(){clears++}})
  const saved=await submit(async ({params, request, headers, formData})=>{
    assert.equal(request.method,'POST')
    assert.equal(await request.text(),'track=a&track=b')
    assert.deepEqual(formData.getAll('track'), ['a','b'])
    assert.equal(params.slug,'blue')
    headers.append('set-cookie','a=1; HttpOnly')
    return new Response(null,{status:307,headers:{location:'/shelf','set-cookie':'b=2; HttpOnly'}})
  })
  assert.deepEqual(saved.headers.getSetCookie(),['a=1; HttpOnly','b=2; HttpOnly'])
  assert.equal(saved.headers.get('location'),'/shelf')
  assert.equal(saved.headers.get('cache-control'),'private, no-store')
  const failed=await submit(()=>({error:'Choose a track',value:'a'}))
  assert.equal(failed.request.method,'GET')
  assert.equal(failed.request.url,url)
  assert.equal(failed.request.headers.has('content-type'),false)
  assert.equal(failed.request.body,null)
  assert.deepEqual(JSON.parse(failed.feedback),{error:'Choose a track',value:'a'})
  assert.equal(clears,1)
  await assert.rejects(submit(()=>new Response(null,{status:403})),e=>e.status===403)
  await assert.rejects(submit(()=>new Response(null,{status:303,headers:{location:'https://elsewhere.example/'}})),/same origin/)
  await assert.rejects(submit(()=>({private:'should never appear'})),/Return/)
  await assert.rejects(submit(()=>({error:'bad',field:undefined})),/undefined/)
})

test('validation checks the same snapshot sent to the browser', async () => {
  const submit = result => runAction(()=>result,form(),{})
  const snapshot = {error:'Required',fields:{title:'Missing'}}
  const checked = await submit(new Proxy(snapshot,{
    get(_,key) { if (key === 'error') assert.fail('Re-read validation message') }
  }))
  assert.deepEqual(JSON.parse(checked.feedback),snapshot)
  await assert.rejects(submit(new Proxy({error:''},{ get:()=>'Changed' })),/Return/)
})

test('enhanced saves refresh in one response only when no browser state or destination changes',async()=>{
  const header={origin,cookie:'session=origin',authorization:'Bearer demo'}
  let cleared=0
  const submit=fn=>runAction(fn,form(undefined,header),{slug:'blue'},{clear(){cleared++}},true)
  const fresh=await submit(()=>{})
  assert.equal(cleared,1)
  assert.equal(fresh.feedback,undefined)
  assert.equal(fresh.request.method,'GET')
  assert.equal(fresh.request.url,url)
  assert.equal(fresh.request.body,null)
  assert.equal(fresh.request.headers.get('cookie'),header.cookie)
  assert.equal(fresh.request.headers.get('authorization'),header.authorization)
  assert(!fresh.request.headers.has('content-type'))
  for(const [key,value] of [['set-cookie','session=changed'],['location','/next'],
    ['clear-site-data','"cookies"'],['x-confirmation','1']]) {
    const result=await submit(({headers})=>{headers.set(key,value)})
    assert.equal(result.request,undefined)
    assert.equal(result.headers.get(key),value)
    assert.equal(result.headers.get('cache-control'),'private, no-store')
  }
  const redirect=await submit(()=>Response.redirect(url,303))
  assert.equal(redirect.request,undefined)
  assert.equal(redirect.headers.get('location'),'/records/blue?view=all')
  assert.equal(cleared,6)
})

test('a form action cannot be published as a static export', async t=>{
  mkdirSync(join(root,'.work'), {recursive:true})
  const dir=mkdtempSync(join(root,'.work','actions-export-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'app'))
  writeFileSync(join(dir,'tsconfig.json'), text(join(root,'tests/fixture/tsconfig.json')))
  writeFileSync(join(dir,'app/page.tsx'),`
    import type {ActionContext,PageProps} from 'blessjs'
    export const prerender = true
    export async function action({formData}: ActionContext) {
      if (!formData.get('name')) return {error:'Enter a name'}
    }
    export default function Page({actionData}: PageProps<undefined, typeof action>) {
      return <form method="post"><input name="name"/><p>{actionData?.error}</p><button>Join</button></form>
    }`)
  await assert.rejects(exportSite(dir),/action\(\) needs a server/)
  assert(!existsSync(join(dir,'dist')))
})
