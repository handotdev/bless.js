import test from 'node:test'
import assert from 'node:assert/strict'
import { runAction } from '../packages/blessjs/src/action.mjs'
import { multipartFields } from '../packages/blessjs/src/multipart.mjs'
import { splitPage } from '../packages/blessjs/src/split.mjs'

const origin = 'https://uploads.example'
function submit(body, action, headers = {origin}) {
  const request = new Request(origin + '/form', {method:'POST', headers, body})
  return runAction(action, request, {}, null, true, undefined, multipartFields)
}

test('uploads require a literal opt-in with an action and stay out of the browser module', () => {
  const action = 'export function action() {}'
  for (const option of ['export let multipart = true', 'export const multipart = "true"', 'export function multipart() {}',
    'export const multipart = false', 'export { multipart } from "./flags"'])
    assert.throws(() => splitPage(action + '\n' + option), /export const multipart = true/)
  assert.throws(() => splitPage('export const multipart = true'), /needs an exported action/)
  const file = action + '\nexport const multipart = true, title = "Avatar"'
  const split = splitPage(file)
  assert.deepEqual(split.exports,['action','multipart'])
  assert.doesNotMatch(split.code,/action|multipart/)
  assert.match(split.code,/Avatar/)
})

test('multipart actions preserve binary uploads, repeated values and the original request', async () => {
  const form = new FormData()
  const bytes = Buffer.from([0,1,255,254,13,10,9,123,125])
  form.append('tag','studio')
  form.append('upload',new File([bytes], 'image.bin', {type:'application/octet-stream'}))
  form.append('tag','日本語')
  form.append('upload',new File([], 'empty.txt'))
  const result = await submit(form, async ({formData,request}) => {
    assert.ok(formData instanceof FormData)
    assert.deepEqual([...formData.keys()],['tag','upload','tag','upload'])
    const [file,empty] = formData.getAll('upload')
    assert.equal(file.name,'image.bin')
    assert.equal(file.type,'application/octet-stream')
    assert.deepEqual(Buffer.from(await file.arrayBuffer()),bytes)
    assert.equal(empty.size,0)
    assert.deepEqual(formData.getAll('tag'),['studio','日本語'])
    assert.equal(request.bodyUsed,false)
    assert.deepEqual((await request.formData()).getAll('tag'),['studio','日本語'])
    return {error:'Need a title'}
  })
  assert.equal(result.request.method,'GET')
  assert.equal(result.request.headers.get('content-type'),null)
  assert.equal(result.request.body,null)
  assert.equal(result.feedback,'{"error":"Need a title"}')
  await submit(new URLSearchParams('tag=1&tag=2'), ({formData}) => {
    assert.ok(formData instanceof FormData)
    assert.deepEqual(formData.getAll('tag'),['1','2'])
  })
})

test('origin, malformed bodies and field limits are checked before running an upload action', async () => {
  const reject = (body, headers, status) => assert.rejects(submit(body, () => assert.fail('called'), headers),
    e => e instanceof Response && e.status === status)
  const type = 'multipart/form-data; boundary=sample'
  const headers = {origin, 'content-type':type}
  await reject('bad', {...headers, origin:'https://other.example'}, 403)
  await reject('bad', {...headers, 'sec-fetch-site':'cross-site'}, 403)
  await reject('bad', {...headers, 'content-type':'multipart/form-data'}, 400)
  await reject('bad', headers, 400)
  await reject('{}', {...headers, 'content-type':'application/json'}, 415)
  const part = '--sample\r\nContent-Disposition: form-data; name="tag"\r\n\r\nx\r\n'
  await reject(part, headers, 400)
  await reject(part.repeat(4097) + '--sample--\r\n', headers, 413)
  await submit(part.repeat(4096) + '--sample--\r\n', ({formData}) => {
    assert.equal(formData.getAll('tag').length,4096)
  }, {origin, 'content-type':'multipart/form-data; boundary="sample"'})
})
