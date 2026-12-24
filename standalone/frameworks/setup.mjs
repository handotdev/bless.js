// Pinned public controls. Keep npm, its cache, configuration and toolchain
// local to this lab. Only the explicit preparation step needs a network.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,mkdtempSync,copyFileSync} from 'node:fs'
import {dirname,join,relative} from 'node:path'
import {root} from '../../bench/fixture.mjs'
import {bundles} from './fixture.mjs'

export const area=join(root,'.work/standalone/frameworks')
const release='26.15.1'
const hash='61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515'
const folder='node-v'+release+'-darwin-arm64',archive=folder+'.tar.gz'
export const sdk=join(area,folder),node=join(sdk,'bin/node')
export const pkg=join(sdk,'lib/node_modules/npm/bin/npm-cli.js')
export const digest=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
export const json=f=>JSON.parse(readFileSync(f,'utf8'))
export const encode=data=>JSON.stringify(data,null,2)+'\n'
export const lock=framework=>framework==='next'?join(root,'bench/next/package-lock.json'):
  join(import.meta.dirname,'locks',framework+'.json')
export const depRoot=id=>join(area,'deps',id)
export const meta=id=>id==='next'?json(join(root,'bench/next/package.json')):bundles[id]
export const environment=(home,bin=sdk)=>({HOME:home,PATH:join(bin,'bin')+':/usr/bin:/bin:/usr/sbin:/sbin',
  LANG:'en_US.UTF-8',NO_COLOR:'1',CI:'1',NEXT_TELEMETRY_DISABLED:'1',NITRO_TELEMETRY_DISABLED:'1',
  npm_config_cache:join(area,'npm'),npm_config_userconfig:'/dev/null',npm_config_globalconfig:join(area,'empty-npmrc'),
  npm_config_registry:'https://registry.npmjs.org/',npm_config_update_notifier:'false'})
async function tool(download){
  assert.equal(process.platform+'-'+process.arch,'darwin-arm64')
  const file=join(area,archive)
  if(!existsSync(file)){
    assert(download,'Use --fetch to download the pinned public Node toolchain')
    const res=await fetch('https://nodejs.org/dist/v'+release+'/'+archive,{redirect:'error',signal:AbortSignal.timeout(180000)})
    assert.equal(res.status,200)
    const bytes=Buffer.from(await res.arrayBuffer())
    assert.equal(createHash('sha256').update(bytes).digest('hex'),hash)
    writeFileSync(file,bytes,{flag:'wx'})
  }
  assert.equal(digest(file),hash)
  if(!existsSync(sdk)){
    const privateDir=mkdtempSync(join(area,'extract-'))
    execFileSync('tar',['-xzf',file,'-C',privateDir])
    renameSync(join(privateDir,folder),sdk)
  }
  assert.equal(execFileSync(node,['--version'],{encoding:'utf8'}).trim(),'v'+release)
  return {version:release,archive,hash,node:digest(node)}
}
export function validate(id,data){
  assert.deepEqual(data.packages[''].dependencies,meta(id).dependencies)
  assert.deepEqual(data.packages[''].devDependencies,meta(id).devDependencies)
  const licenses={}
  for(const [name,p] of Object.entries(data.packages)){
    if(!name)continue
    assert.match(name,/^node_modules\//)
    assert(!p.link,name)
    const url=new URL(p.resolved)
    assert.equal(url.origin,'https://registry.npmjs.org')
    assert(!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname.endsWith('.tgz'))
    assert.match(p.integrity,/^sha512-[A-Za-z0-9+/]{86}==$/,name)
    assert.equal(typeof p.version,'string')
    const license=p.license||'unlisted'
    licenses[license]=(licenses[license]??0)+1
  }
  for(const name of ['react','react-dom'])assert.equal(data.packages['node_modules/'+name].version,'19.3.1')
  return licenses
}
async function prepare(){
  const opts=process.argv.slice(2)
  assert(opts.every(k=>['--fetch','--lock','router','start','next'].includes(k)))
  const scope=opts.filter(k=>!k.startsWith('-'))
  const download=opts.includes('--fetch'),initial=opts.includes('--lock')
  assert(!initial||download)
  const home=join(area,'home')
  mkdirSync(home,{recursive:true,mode:0o700})
  const t=await tool(download)
  const env=environment(home)
  const platforms=scope.length?scope:['router','start','next']
  const info={toolchain:{...t,npm:execFileSync(node,[pkg,'--version'],{encoding:'utf8',env}).trim()},bundles:{}}
  console.log(info.toolchain)
  for(const id of platforms){
    const manifest=meta(id),file=lock(id)
    const install=depRoot(id)
    mkdirSync(dirname(install),{recursive:true})
    const work=mkdtempSync(join(dirname(install),id+'-'))
    writeFileSync(join(work,'package.json'),encode(manifest))
    const npm=(...args)=>execFileSync(node,[pkg,...args,'--no-audit','--no-fund','--ignore-scripts','--engine-strict',
      download?'--prefer-offline':'--offline'],{env,cwd:work,stdio:'inherit',timeout:360000})
    const copy=join(work,'package-lock.json')
    if(!existsSync(file)){
      assert(initial&&id!=='next','Missing pinned lockfile for '+id)
      npm('install','--package-lock-only')
      const data=json(copy)
      validate(id,data)
      mkdirSync(dirname(file),{recursive:true})
      writeFileSync(file,encode(data),{flag:'wx'})
    }else copyFileSync(file,copy)
    const licenses=validate(id,json(file))
    console.log(id,digest(file),licenses)
    npm('ci')
    assert.equal(digest(copy),digest(file))
    for(const [name,version] of Object.entries({...manifest.dependencies,...manifest.devDependencies})){
      assert.equal(json(join(work,'node_modules',name,'package.json')).version,version,name)
    }
    if(existsSync(install)){
      const backup=mkdtempSync(join(dirname(install),'prior-'))
      renameSync(install,join(backup,id))
    }
    renameSync(work,install)
    info.bundles[id]={licenseCounts:licenses,lock:digest(file),version:manifest.version,path:relative(root,install)}
    writeFileSync(join(area,id+'.json'),encode({toolchain:info.toolchain,info:info.bundles[id]}))
    console.log('Installed',id)
  }
}
if(process.argv[1]===import.meta.filename)await prepare()
