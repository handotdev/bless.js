// Freeze the exact public site tree. Never copy a sibling's checkout,
// generated output, environment, git config or the old starter archive.
import assert from 'node:assert/strict'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {here,root,copy,make,digest,files,text,save,print,json,replace} from './shared.mjs'
import {publicNames} from './product.mjs'
const revision='f907855b898b9fa8adeb8725bd338bcebb57f5ca'
const dir=join(root,'standalone/artifacts/input-vessel')
const manifest=join(here,'landing-lock.json')
const old='create-bless-0.1.0-alpha.1.tgz'

function snapshot(repo){
  const git=(...args)=>execFileSync('git',['-C',repo,...args],{maxBuffer:16<<20})
  const tree=revision+':examples/docs'
  const selected=git('ls-tree','-r','--name-only','-z',tree).toString().split('\0').filter(Boolean)
  assert.equal(selected.length,68)
  make(dir)
  const source={}
  for(const name of selected){
    if(name==='public/'+old)continue
    assert(/^(?:(?:app|lib|samples|public)\/|tsconfig\.json$)/.test(name)&&!name.includes('..'))
    source[name]=digest(save(join(dir,name),git('show',tree+'/'+name)))
  }
  save(manifest,print({site:'https://vesseljs.com',revision,base:'examples/docs',source}))
}
export function checkSite(){
  const lock=json(manifest)
  assert.equal(lock.revision,revision)
  assert.deepEqual(files(dir),Object.keys(lock.source).sort())
  for(const [file,sha] of Object.entries(lock.source))assert.equal(digest(join(dir,file)),sha,file)
  return lock
}

// The sample is a real downloadable project fragment. Replace the import
// inside the ZIP as well. Store fixed dates and permissions for stable bytes.
function picker(){
  return execFileSync('python3',['-c',String.raw`
import io,sys,zipfile
out=io.BytesIO()
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as src, zipfile.ZipFile(out,'w') as dst:
    assert len(src.namelist())==7
    for name in sorted(src.namelist()):
        assert name.startswith(('app/example/', 'public/sleeves/')) and '..' not in name
        data=src.read(name)
        if name.endswith('.tsx'):
            data=data.replace(b'blessjs',b'vesseljs')
        assert b'blessjs' not in data
        ent=zipfile.ZipInfo(name,(2026,12,23,0,0,0))
        ent.create_system=3
        ent.external_attr=0o100644<<16
        dst.writestr(ent,data)
sys.stdout.buffer.write(out.getvalue())
`],{input:readFileSync(join(dir,'public/record-picker.zip'))})
}
export function landing(app,packages,log=x=>x){
  log(manifest)
  const {source}=checkSite()
  const {generator}=json(join(packages,'manifest.json'))
  const starter=generator.name
  const size=(generator.bytes/1048576).toFixed(1)+' MiB'
  const crate=text(log(join(here,'starter/crate.tsx')))
  assert.equal(digest(copy(join(packages,starter),join(app,'public',starter))),generator.sha256)
  for(const name of Object.keys(source)){
    const src=join(dir,name),dest=join(app,name)
    if(name==='public/record-picker.zip'){save(dest,picker());continue}
    if(name.startsWith('public/')){copy(src,dest);continue}
    let body=publicNames(text(src).replaceAll(old,starter)).replaceAll('BLESS_ORIGIN','VESSEL_ORIGIN').replaceAll('.bless`','.vessel`')
    switch(name){
      case 'app/page.tsx':{
        body=replace(body,'The fastest React framework','React framework, built with Blood')
        body=replace(body,'The fastest<br />React framework','React framework,<br />built with Blood')
        body=body.replaceAll('Next.js-style file routing with an ultra-fast runtime written in Blood.',
          'Write TypeScript and React. Ship your server, pages and assets in one executable.')
        body=replace(body,'<Link className="readDocs"',`<a className="readDocs" download href="/${starter}">Download starter</a>
          <Link className="readDocs"`)
        break
      }
      case 'app/landing.css':
        body+='\n#intro .readDocs + .readDocs { margin-inline-start: 1.4em; }\n'
        body+='@media (max-width: 920px) { .madeWith { position: static; width: fit-content; margin: 12px auto 22px; } }\n'
        break
      case 'app/features.tsx':
        body=replace(body,'React without the ceremony.','From a page to an executable.')
        break
      case 'app/site.tsx':
        body=replace(body,'Start a Vessel app using https://vesseljs.com/docs','Create my-app with the Vessel starter I downloaded.')
        body=replace(body,'npx --yes https://vesseljs.com/'+starter,'npx --yes ./'+starter)
        break
      case 'app/docs/page.tsx':
        body=replace(body,'582 KiB',size)
        body=replace(body,'Apple silicon Macs and Linux arm64 with glibc','Apple silicon Macs and glibc Linux on arm64 and x64')
        body=replace(body,'In the alpha starter, a separate Node.js process runs loaders and renders React. An experimental',
          'By default, a separate Node.js process runs loaders and renders React. The experimental')
        body=replace(body,'embeds QuickJS-NG','embeds V8')
        body=replace(body,/<b>Experimental\.<\/b>[^]+?still in development\./,
          `<b>Experimental.</b> This starter includes the native hosts. From <code>my-app</code>, run the commands below on Apple silicon with codesign or glibc Linux on arm64 or x64.
            </p>
            <Listing file="Terminal" terminal source={"npm run build -- --standalone\\n./dist/my-app"} />
            <p>
              Keep this preview on loopback. Stop the previous server before using port 3000.`)
        break
      case 'app/benchmarks.tsx':
        body=body.replaceAll(/\bbless\b/g,'vessel')
        body=replace(body,'A clean production build with strict type checks.','Earlier alpha · Blood with a Node.js renderer.')
        body=replace(body,'Same record shop, same Apple M4 Pro. Each row has its own scale.','Earlier alpha on Apple M4 Pro. Each row has its own scale.')
        body=replace(body,'Median of five runs','Both Vessel adapters used Node.js for rendering. Median of five runs')
        break
      case 'app/layout.tsx':
        body=body.replaceAll('bless-theme','vessel-theme')
        break
      case 'lib/guides.server.ts':
        body=replace(body,'macOS arm64 and Linux arm64 with glibc','macOS arm64 and glibc Linux on arm64 and x64')
        body=replace(body,'The benchmark generates','This archived alpha used Node.js for both renderers. The benchmark generates')
        body=replace(body,'Ship `.vessel/build`','For the regular Node.js build, ship `.vessel/build`')
        body=replace(body,'{ title:"Check the Docker image"',`{ title:"Package one executable", text:[
      "On Apple silicon or glibc Linux (arm64 or x64), try the experimental standalone command in my-app. It embeds V8 and React. Move the resulting executable to a matching machine. Supply data and secrets at runtime and keep the preview on loopback."
    ], examples:[shell("npm run build -- --standalone\\n./dist/my-app")] },
    { title:"Check the earlier Docker example"`)
        break
      case 'samples/crate.tsx':body=crate;break
      case 'lib/snippets.json':body=print({...JSON.parse(body),crate});break
    }
    assert(!/blessjs|create-bless|\.bless|QuickJS-NG|The fastest React framework|without the ceremony/.test(body),name)
    save(dest,body)
  }
}
if(import.meta.filename===process.argv[1]){
  if(process.argv[2]==='--snapshot')snapshot(resolve(process.argv[3]))
  const {source}=checkSite()
  console.log(revision,Object.keys(source).length,'pinned landing inputs')
}
