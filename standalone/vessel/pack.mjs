// Stage an installable SDK and a self-contained create-vessel locally.
// No registry reads, registry publication or mutation of existing archives.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {readFileSync,statSync} from 'node:fs'
import {area,here,root,work,evidence,targets,sdkVersion as version,stamp,make,label,json,text,hash,digest,file,files,
  print,copy,save,recording,replay} from './shared.mjs'
import {framework,generator} from './product.mjs'
import {verifyHost,runtime,receipt} from './native.mjs'
import {listener,proof,verifyListener} from './listeners.mjs'

export const packDir=run=>join(area,'packs',label(run))
export const bundles=run=>join(packDir(run),'packages')
export const report=run=>join(evidence,'packs',label(run)+'.json')
export const packageEnv=home=>({HOME:home,PATH:process.env.PATH,LANG:'en_US.UTF-8',CI:'1',
  npm_config_cache:join(root,'.work/npm'),npm_config_userconfig:'/dev/null',
  npm_config_globalconfig:join(home,'empty-npmrc'),npm_config_offline:'true',npm_config_audit:'false',
  npm_config_fund:'false',npm_config_update_notifier:'false',npm_config_ignore_scripts:'true'})

function archive(dir,dest,env){
  const [meta]=JSON.parse(execFileSync('npm',['pack','--offline','--ignore-scripts','--json','--pack-destination',dest],
    {cwd:dir,env,encoding:'utf8',timeout:300000,maxBuffer:1<<22}))
  const f=join(dest,meta.filename)
  const entries=meta.files.map(r=>r.path).sort()
  assert.deepEqual(entries,files(dir))
  assert.equal(meta.version,version)
  assert.equal(meta.filename,meta.name+'-'+version+'.tgz')
  assert.equal(meta.integrity,'sha512-'+Buffer.from(hash(readFileSync(f),'sha512'),'hex').toString('base64'))
  const members={}
  for(const p of entries){
    assert(!/(?:^|\/)(?:node_modules|\.work|\.bless|\.vessel|\.env|\.git)(?:\/|$)/.test(p),p)
    assert(!p.includes('..'))
    members[p]=digest(join(dir,p))
  }
  return {...file(f),id:meta.name,integrity:meta.integrity,unpacked:meta.unpackedSize,members}
}

export function pack(run,hosts,platforms=targets,listeners,prebuilt){
  const started=stamp()
  const base=make(packDir(run)),dest=make(bundles(run))
  const sdk=make(join(base,'vesseljs')),tool=make(join(base,'create-vessel'))
  const env=packageEnv(make(join(base,'home')))
  const {source,log}=recording()
  assert(platforms.includes('darwin-arm64')&&new Set(platforms).size===platforms.length)
  for(const f of ['shared.mjs','pack.mjs','product.mjs'])log(join(here,f))
  const adapters={},linked={}
  if(listeners){
    log(join(here,'listeners.mjs'))
    for(const t of platforms){
      const bin=prebuilt?join(prebuilt,'bin/vessel-'+t):listener(listeners,t)
      const meta=verifyListener(listeners,t,bin)
      log(proof(listeners,t))
      adapters[t]=bin
      linked[t]=meta.output.sha256
    }
  }
  const core=framework(sdk,log,platforms,adapters)
  const builds={}
  for(const target of platforms){
    assert(targets.includes(target))
    const input=prebuilt?join(prebuilt,'bin/standalone',target):runtime(hosts,target)
    const checked=verifyHost(hosts,target,input)
    log(receipt(hosts,target))
    for(const f of ['host.json','vessel','licenses.txt'])copy(join(input,f),join(sdk,'bin/standalone',target,f))
    assert(statSync(join(sdk,'bin/standalone',target,'vessel')).mode&0o111)
    builds[target]=checked.info
  }
  const runtimePack=archive(sdk,dest,env)
  copy(join(dest,runtimePack.name),join(tool,'runtime/vesseljs.tgz'))
  generator(tool,log,core,runtimePack.integrity)
  const creator=archive(tool,dest,env)
  assert.equal(creator.members['runtime/vesseljs.tgz'],runtimePack.sha256)
  const inventory={version,framework:runtimePack,generator:creator,platforms,hosts:builds,listeners:linked}
  save(join(dest,'manifest.json'),print(inventory))
  save(join(dest,'SHA256SUMS'),[runtimePack,creator].map(a=>a.sha256+'  '+a.name+'\n').join(''))
  const logData={run,hosts,listeners,started,ended:stamp(),source,platforms,version,node:process.version,
    npm:execFileSync('npm',['--version'],{env,encoding:'utf8'}).trim(),
    manifest:digest(join(dest,'manifest.json')),checksums:digest(join(dest,'SHA256SUMS'))}
  save(report(run),print(logData))
  return inspectPack(run,dest)
}

export function inspectPack(run,dir=bundles(run)){
  const r=json(report(run))
  replay(r.source)
  assert.equal(r.run,run)
  assert.equal(digest(join(dir,'manifest.json')),r.manifest)
  assert.equal(digest(join(dir,'SHA256SUMS')),r.checksums)
  const inv=json(join(dir,'manifest.json'))
  assert.equal(inv.version,version)
  assert.deepEqual(inv.platforms,r.platforms)
  assert.deepEqual(files(dir),['manifest.json','SHA256SUMS',inv.framework.name,inv.generator.name].sort())
  for(const [id,item] of [['vesseljs',inv.framework],['create-vessel',inv.generator]]){
    assert.equal(item.id,id)
    assert.equal(item.name,id+'-'+version+'.tgz')
    assert.equal(digest(join(dir,item.name)),item.sha256)
    assert(text(join(dir,'SHA256SUMS')).includes(item.sha256+'  '+item.name+'\n'))
  }
  assert.equal(inv.generator.members['runtime/vesseljs.tgz'],inv.framework.sha256)
  for(const t of inv.platforms){
    const host=json(receipt(r.hosts,t))
    if(r.listeners){
      const listenerHash=json(proof(r.listeners,t)).output.sha256
      assert.equal(inv.listeners[t],listenerHash)
      assert.equal(inv.framework.members['bin/vessel-'+t],listenerHash)
    }
    assert.deepEqual(inv.hosts[t],host.info)
    assert.equal(inv.framework.members['bin/standalone/'+t+'/vessel'],host.info.sha256)
    assert.equal(inv.framework.members['bin/standalone/'+t+'/licenses.txt'],host.info.licenseSha256)
  }
  return inv
}
if(import.meta.filename===process.argv[1]){
  const [run,hosts,mode,listeners]=process.argv.slice(2)
  if(hosts!=='--check')assert(['--mac','--all'].includes(mode),'Choose --mac or --all, then the listener build label.')
  const inv=hosts==='--check'?inspectPack(run):pack(run,hosts,mode==='--mac'?['darwin-arm64']:targets,listeners)
  for(const f of [inv.framework,inv.generator])console.log(f.name,f.bytes,f.sha256)
}
