// The app owns authorization. Use the same cookie and backing store for
// its loader and action, with a real revocation between opening and saving.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'

export const draftPage = `
  import { DatabaseSync } from 'node:sqlite'
  import type { LoadContext, ActionContext, PageProps } from 'blessjs'

  function withAccess<T>({request,params}:Pick<LoadContext<'owner'>,'request'|'params'>,
    operation:(db:DatabaseSync,owner:string)=>T) {
    const db = new DatabaseSync(process.env.SHELF_DB!)
    try {
      const key = request.headers.get('cookie')?.match(/(?:^|; *)member=([a-f0-9]{48})(?:;|$)/)?.[1]
      const row = key && db.prepare("SELECT owner FROM members WHERE token=?").get(key)
      if (!row) throw new Response('PRIVATE_MEMBER_LOOKUP',{status:401})
      if (row.owner !== params.owner) throw new Response('PRIVATE_OWNER_CHECK',{status:403})
      return operation(db,params.owner)
    } finally { db.close() }
  }
  export function load(ctx:LoadContext<'owner'>) {
    return withAccess(ctx,(db,owner)=>String(db.prepare("SELECT title FROM drafts WHERE owner=?").get(owner)!.title))
  }
  export function action(ctx:ActionContext<'owner'>) {
    withAccess(ctx,(db,owner)=>{
      db.prepare("UPDATE drafts SET title=? WHERE owner=?").run(ctx.formData.get('title'),owner)
    })
  }
  export default function Draft({data}:PageProps<typeof load>) {
    return <main><h1>{data}</h1><form method="post">
      <input aria-label="Draft title" name="title"/><button>Update draft</button>
    </form></main>
  }`

const path='/drafts/blue'
const privateFields=/PRIVATE_MEMBER_LOOKUP|PRIVATE_OWNER_CHECK|SELECT owner FROM members/
export function checkPrivateFields(source) {
  assert.doesNotMatch(source,privateFields)
}

export async function checkAccess(server, database, packed, chrome) {
  const db=new DatabaseSync(database)
  const member=owner=>{
    const token=randomBytes(24).toString('hex')
    db.prepare('INSERT INTO members VALUES (?,?)').run(token,owner)
    return token
  }
  const revoke=token=>db.prepare('DELETE FROM members WHERE token=?').run(token)
  const titles=()=>db.prepare('SELECT title FROM drafts ORDER BY owner').all().map(r=>r.title)
  const send=(token,enhanced,title)=>server.get(path,{
    redirect:'manual',method:title?'POST':'GET',
    headers:{origin:server.url,...token?{cookie:'member='+token}:{},
      ...enhanced?{accept:packed?'application/vnd.vessel+json':'application/vnd.bless+json'}:{}},
    body:title?new URLSearchParams({title,owner:'blue'}):undefined
  })
  try {
    db.exec(`CREATE TABLE members(token TEXT PRIMARY KEY,owner TEXT);
      CREATE TABLE drafts(owner TEXT PRIMARY KEY,title TEXT);
      INSERT INTO drafts VALUES ('blue','Blue draft'),('red','Red draft')`)
    const owner=member('blue'),other=member('red')
    const first=await send(owner,false,'First revision')
    assert.equal(first.status,303)
    assert.equal(first.headers.get('location'),path)
    assert.deepEqual(titles(),['First revision','Red draft'])
    const saved=await send(owner,true,'Final revision')
    assert.equal(saved.status,200)
    assert.equal((await saved.json()).data,'Final revision')
    assert.equal(saved.headers.get('cache-control'),'private, no-store')
    revoke(owner)
    for (const enhanced of [false,true]) {
      for (const [token,status] of [['',401],[owner,401],[other,403]]) {
        for (const title of [undefined,'Unwanted change']) {
          const response=await send(token,enhanced,title)
          assert.equal(response.status,status)
          assert.match(response.headers.get('cache-control'),/no-store/)
          assert(!response.headers.has('set-cookie'))
          const body=await response.text()
          checkPrivateFields(body)
          assert.doesNotMatch(body,/Final revision|Red draft|Unwanted change/)
          if (token) assert(!body.includes(token))
          const expected=status===401?'Sign in required':'Access denied'
          if (enhanced) {
            const {error}=JSON.parse(body)
            assert.equal(error.status,status)
            assert.equal(error.title,expected)
          } else assert(body.includes('<h1>'+expected+'</h1>'))
        }
      }
      if (!chrome) continue
      const token=member('blue')
      const context=await chrome.newContext({javaScriptEnabled:enhanced})
      try {
        await context.addCookies([{name:'member',value:token,url:server.url,httpOnly:true}])
        const tab=await context.newPage()
        tab.setDefaultTimeout(7000)
        const posts=[]
        tab.on('request',r=>{if(r.method()==='POST') posts.push(r.isNavigationRequest())})
        if (enhanced) {
          await tab.goto(server.url+'/start')
          await tab.locator('html[data-bless-ready="true"]').waitFor()
          await tab.getByText('My draft').click()
        } else await tab.goto(server.url+path)
        await tab.getByRole('heading',{name:'Final revision'}).waitFor()
        await tab.getByLabel('Draft title').fill('Withdrawn')
        revoke(token)
        const [response]=await Promise.all([
          tab.waitForResponse(r=>r.request().method()==='POST'),
          tab.getByRole('button',{name:'Update draft'}).click()
        ])
        assert.equal(response.status(),401)
        await tab.locator('form').waitFor({state:'detached'})
        const text=await tab.locator('main').innerText()
        assert.match(text,/401/)
        assert.match(text,/Sign in required/)
        assert.doesNotMatch(text,/Final revision|Withdrawn/)
        assert.deepEqual(posts,[!enhanced])
      } finally { await context.close() }
    }
    assert.deepEqual(titles(),['Final revision','Red draft'])
  } finally { db.close() }
}
