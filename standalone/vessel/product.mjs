// Build the Vessel SDK from the same compiler, router, HMR and renderer as
// the compact SDK. Never mutate the archived release or replace app text.
import assert from 'node:assert/strict'
import {join,basename} from 'node:path'
import {here,root,text,json,files,save,copy,version,print,replace} from './shared.mjs'
import {optimizeLinker} from './compiler.mjs'
import {pipeline} from './pipeline.mjs'
import {update as renderRequest} from './request-path.mjs'
const sdk=join(root,'packages/blessjs')
const scaffolder=join(root,'packages/create-bless')
const brand=join(root,'standalone/brand')

export const publicNames=s=>s
  .replaceAll('create-bless','create-vessel').replaceAll('blessjs','vesseljs')
  .replaceAll(/(?<![Xx]-)\bBless\b/g,'Vessel')
  .replaceAll(/\bbless(?= (?:dev|build|start|explain|--help|\x24\{command\}))/g,'vessel')
  .replaceAll(/(?<!vnd)\.bless(?=['"/\s-])/g,'.vessel')
  .replaceAll('bless-app','vessel-app')

// Keep format 1 stable for existing HTML, selectors and the Blood + Node
// adapter. Both navigation media types are accepted. VESSEL_* settings
// take precedence over equivalent BLESS_* settings when both are present.
export function sourceFile(file,input){
  let data=publicNames(input)
  if(file==='src/serve.mjs'){
    data=replace(data,'bless-${process.platform}-','vessel-${process.platform}-')
    data=replace(data,'env: { BLESS_PARENT: String(process.pid) }',
      'env: { VESSEL_PARENT: String(process.pid), BLESS_PARENT: String(process.pid) }')
  }
  if(file==='src/serve.mjs'||file==='src/runtime.mjs'){
    data=replace(data,'process.env.BLESS_ORIGIN','process.env.VESSEL_ORIGIN ?? process.env.BLESS_ORIGIN')
  }
  if(file==='src/origin.mjs')data=replace(data,'BLESS_ORIGIN must','VESSEL_ORIGIN must')
  if(file==='src/standalone/bundle.mjs')data=optimizeLinker(data)
  if(file==='src/standalone/renderer.mjs'){
    data=replace(data,"native.env('BLESS_ORIGIN')","native.env('VESSEL_ORIGIN') ?? native.env('BLESS_ORIGIN')")
    data=replace(data,"headers.get('accept') === 'application/vnd.bless+json'",
      "['application/vnd.vessel+json','application/vnd.bless+json'].includes(headers.get('accept'))")
  }
  if(file==='src/responses.mjs'){
    data=replace(data,"req.headers.accept === 'application/vnd.bless+json'",
      "['application/vnd.vessel+json','application/vnd.bless+json'].includes(req.headers.accept)")
  }
  if(file==='src/client.mjs')data=replace(data,'application/vnd.bless+json','application/vnd.vessel+json')
  if(file==='src/explain.mjs')data=replace(data,'BLESS_TRACE_FILE=','VESSEL_TRACE_FILE=')
  if(file==='src/standalone/inspect.mjs'){
    data=replace(data,'process.env.BLESS_TRACE_FILE','process.env.VESSEL_TRACE_FILE ?? process.env.BLESS_TRACE_FILE')
    data=replace(data,'process.env.VESSEL_TRACE_FILE ?? process.env.BLESS_TRACE_FILE','(process.env.VESSEL_TRACE_FILE ?? process.env.BLESS_TRACE_FILE)')
  }
  if(file==='src/standalone/package.mjs'){
    data=replace(data,/import \{ execFileSync \}[^\n]*/,"import { assemble, checkDestination } from './executable.mjs'")
    data=replace(data,/import \{ crc32 \}[^\n]*\n/,'')
    data=replace(data,/import \{ closeSync[^\n]*/,"import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'")
    data=replace(data,/^const marker = [^\n]*\n/m,'')
    data=replace(data,/function extendLinkEdit\([^]*?(?=export async function buildStandalone)/,'')
    data=replace(data,"join(native,'bless')","join(native,'vessel')")
    data=replace(data,'standalone/native/build.sh','npm run pack:vessel')
    data=replace(data,'descriptor.target !== target || sha256(readFileSync(template)) !== descriptor.sha256',
      "descriptor.target !== target || descriptor.framework !== 'Vessel' || descriptor.version !== version ||\n      sha256(readFileSync(join(native,'licenses.txt'))) !== descriptor.licenseSha256")
    data=replace(data,'const info = { name, version, target,',
      "const info = { name, framework:'Vessel', version, target, shared:descriptor.shared, components:descriptor.components,")
    data=replace(data,'assemble(template,tmp,payload,mac)','assemble(template,tmp,payload,mac,descriptor)')
    data=data.replaceAll('checkDestination(dest)','checkDestination(dest,descriptor.locator)')
  }
  return renderRequest('hex',file,pipeline(file,data))
}

export function framework(dest,record,platforms,adapters){
  const from=f=>record(join(sdk,f))
  const pkg=json(from('package.json'))
  Object.assign(pkg,{name:'vesseljs',version,bin:{vessel:'./bin/vessel.mjs'},
    description:'React framework, built with Blood. One file router, colocated loaders and an optional standalone executable.',
    homepage:'https://vesseljs.com',repository:{type:'git',url:'git+https://github.com/handotdev/vessel.js.git'}})
  save(join(dest,'package.json'),print(pkg))
  save(join(dest,'bin/vessel.mjs'),publicNames(text(from('bin/bless.mjs'))),0o755)
  for(const name of files(join(sdk,'src'))){
    const f='src/'+name
    assert(/\.(mjs|ts)$/.test(f),name)
    save(join(dest,f),sourceFile(f,text(from(f))))
  }
  for(const name of ['compiler.mjs','render.mjs','request-path.mjs','pipeline.mjs'])record(join(here,name))
  copy(record(join(here,'resolver.mjs')),join(dest,'src/standalone/resolver.mjs'))
  copy(record(join(here,'executable.mjs')),join(dest,'src/standalone/executable.mjs'))
  for(const t of platforms){
    if(adapters?.[t])copy(adapters[t],join(dest,'bin/vessel-'+t))
    else if(t!=='linux-x64')copy(from('bin/bless-'+t),join(dest,'bin/vessel-'+t))
    else throw Error('The linux-x64 distribution requires a compiled Vessel listener.')
  }
  for(const f of files(join(sdk,'bin/notices')))copy(from('bin/notices/'+f),join(dest,'bin/notices',f))
  copy(record(join(here,'SDK.md')),join(dest,'README.md'))
  return pkg
}

export function generator(dest,record,core,integrity){
  const from=name=>record(join(scaffolder,name))
  const pkg=json(from('package.json'))
  Object.assign(pkg,{name:'create-vessel',version,bin:{'create-vessel':'./bin/create-vessel.mjs'},
    description:'Create a local Vessel app with React and TypeScript.',homepage:'https://vesseljs.com'})
  save(join(dest,'package.json'),print(pkg))
  const main=publicNames(text(from('bin/create-bless.mjs')))
    .replaceAll(/\.bless\\n/g,'.vessel\\n')
  save(join(dest,'bin/create-vessel.mjs'),main,0o755)
  const base=join(dest,'template')
  for(const f of ['package.json','tsconfig.json','app/page.tsx','public/print.svg']){
    const source=publicNames(text(from('template/'+f)))
    const content=f==='app/page.tsx'?source.replaceAll('/star.svg','/vessel.svg'):
      f==='public/print.svg'?source.replaceAll('#bf2b1f','#990020'):source
    save(join(base,f),content)
  }
  for(const f of ['app/style.css','README.md'])copy(record(join(here,'starter',basename(f))),join(base,f))
  const logo=text(record(join(brand,'mark.svg'))).replace('currentColor','#990020')
  save(join(base,'public/vessel.svg'),logo)
  for(const file of ['sora.woff2','sora-LICENSE.txt'])copy(record(join(brand,file)),join(base,'public/type',file))
  const locked=JSON.parse(publicNames(text(from('locked-deps.json'))))
  const pin=locked.packages['node_modules/vesseljs']
  pin.version=version
  pin.integrity=integrity
  pin.bin={vessel:'bin/vessel.mjs'}
  const starter=json(join(base,'package.json'))
  for(const k of ['dependencies','name','version','devDependencies'])assert.deepEqual(locked.packages[''][k],starter[k])
  for(const k of ['version','dependencies','peerDependencies','engines'])assert.deepEqual(pin[k],core[k])
  assert.deepEqual(pin.resolved,'file:vendor/vesseljs.tgz')
  for(const [path,entry] of Object.entries(locked.packages)){
    if(!path||entry===pin)continue
    assert.match(entry.resolved,/^https:\/\/registry\.npmjs\.org\/[^?]+\.tgz$/)
    assert.match(entry.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/)
  }
  save(join(dest,'runtime/starter-lock.json'),print(locked))
  copy(record(join(here,'Create.md')),join(dest,'README.md'))
  return pkg
}
