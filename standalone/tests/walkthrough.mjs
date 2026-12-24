// Follow START-HERE in a disposable, independent directory. Keep only results.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,mkdirSync,existsSync,writeFileSync,rmSync,readdirSync,realpathSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {root,digest,json} from '../../tests/support.mjs'
import {launch} from './service.mjs'
import {openBrowser} from '../../bench/browser.mjs'

const label=process.argv[2]??String(Date.now())
assert.match(label,/^[a-z0-9-]+$/)
const file=join(root,'standalone/evidence','walkthrough-'+label+'.json')
writeFileSync(file,'',{flag:'wx'})
const temp=realpathSync(mkdtempSync(join(tmpdir(),'bless-demo-')))
const home=join(temp,'home'),app=join(temp,'my-first')
mkdirSync(home)
const packages=json(join(root,'standalone/artifacts/packages/manifest.json'))
const result={started:new Date(),node:process.version,source:digest(import.meta.filename),
  framework:packages.framework.sha256,generator:packages.generator.sha256,commands:[],passed:false}
const env={PATH:process.env.PATH,HOME:home,LANG:'en_US.UTF-8',npm_config_userconfig:'/dev/null',
  npm_config_cache:join(root,'.work/npm'),npm_config_update_notifier:'false',npm_config_audit:'false'}
const redact=s=>s.replaceAll(temp,'<temp>').replaceAll(root,'<repo>/')
function exec(cwd,cmd,...args){
  const start=performance.now()
  const text=execFileSync(cmd,args,{cwd,env,timeout:90000,encoding:'utf8'})
  result.commands.push({cmd:[cmd,...args].map(redact),ms:Math.round(performance.now()-start),excerpt:redact(text).trim().slice(0,390)})
  return text
}
let browser,server
try {
  assert(!existsSync(join(temp,'node_modules')))
  const start=performance.now()
  exec(root,'npm','run','create:standalone','--',app,...process.argv.includes('--offline')?['--offline']:[])
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),packages.framework.sha256)
  const output=exec(app,'npm','run','build','--','--standalone')
  assert.match(output,/· 1 route ·/)
  assert.match(output,/Run \.\/dist\/my-first --host 127\.0\.0\.1 --port 3000/)
  assert.deepEqual(readdirSync(join(app,'dist')),['my-first'])
  const binary=join(app,'dist/my-first')
  const info=json(join(app,'.bless/build/standalone.json'))
  result.binary=digest(binary)
  assert.equal(info.sha256,result.binary)
  const args=['--host','127.0.0.1','--port','0']
  server=await launch(binary,{cwd:app,args,env:{BLESS_TRACE_FILE:join(app,'.bless/standalone.jsonl')}})
  result.commands.push({cmd:['./dist/my-first',...args]})
  const r=await server.get('/')
  assert.equal(r.status,200)
  assert((await r.text()).replaceAll('<!-- -->','').includes('Hello, <em>world.</em>'))
  result.creationToHTMLms=Math.round(performance.now()-start)
  browser=await openBrowser()
  const page=await browser.newPage()
  await page.goto(server.url)
  await page.waitForFunction(()=>document.documentElement.dataset.blessReady)
  await page.getByRole('button',{name:/Add a star/}).click()
  await page.getByRole('button',{name:/✦ 1/}).waitFor({timeout:3500})
  result.creationToClickMs=Math.round(performance.now()-start)
  result.chrome=browser.version()
  assert.equal(JSON.parse(exec(app,'./dist/my-first','--inspect')).name,'my-first')
  assert.match(exec(app,'./dist/my-first','--licenses'),/QuickJS-NG/)
  assert.match(exec(app,'npm','run','explain','--','/','--json'),/"scope": "route pattern"/)
  await server.stop()
  server=null
  result.passed=true
  console.log('First app ready',result.creationToHTMLms,'ms. First click including installation and Chrome startup',result.creationToClickMs,'ms.')
} catch(e){
  result.error=redact(e.message).slice(0,500)
  throw e
} finally {
  result.finished=new Date()
  writeFileSync(file,JSON.stringify(result,null,2)+'\n')
  await browser?.close()
  await server?.stop()
  rmSync(temp,{recursive:true,force:true})
}
