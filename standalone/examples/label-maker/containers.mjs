// The production image is the existing local scratch recipe. The Node
// client runs in a second image with access only to its loopback network.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {copyFileSync,mkdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {digest,root} from '../../../tests/support.mjs'
import {hash} from '../../tests/helpers.mjs'

export async function checkContainers(dir,output,expected){
  const client='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
  const flags=['--read-only','--security-opt','no-new-privileges','--cap-drop=ALL','--user','65532:65532']
  const docker=(...args)=>execFileSync('docker',args,{timeout:120000,maxBuffer:32*1024*1024})
  const text=(...args)=>docker(...args).toString().trim()
  const http=readFileSync(join(import.meta.dirname,'http.mjs'),'utf8')
  const recipe=join(root,'standalone/deploy')
  const proof={recipe:digest(join(recipe,'Dockerfile')),client,images:[]}
  mkdirSync(dir)
  for(const file of ['Dockerfile','.dockerignore'])copyFileSync(join(recipe,file),join(dir,file))
  for(const arch of ['arm64','amd64']){
    const target=arch==='arm64'?'linux-arm64':'linux-x64'
    const source=join(output,target,'label-maker')
    const platform='linux/'+arch,tag='bless-label-'+randomUUID()
    mkdirSync(join(dir,arch))
    copyFileSync(source,join(dir,arch,'app'))
    let id
    try{
      const image=text('build','--platform',platform,'--network=none','-q','-t',tag,dir)
      id=text('run','--platform',platform,'--network','none','-d',...flags,tag)
      for(let n=0;!text('logs',id).includes('READY 8080');n++){
        assert(n<50,'Startup failed')
        await wait(100)
      }
      const program=http+"\nconsole.log(JSON.stringify(await checkHTTP('http://127.0.0.1:8080','standalone')))"
      const result=JSON.parse(text('run','--rm','--pull=never',...flags,'--network','container:'+id,
        client,'node','--input-type=module','-e',program))
      assert.deepEqual(result,expected)
      const tar=docker('export',id)
      const extract=(...args)=>execFileSync('tar',args,{input:tar,maxBuffer:16*1024**2})
      const sha256=hash(extract('-xOf','-','app'))
      assert.equal(sha256,digest(source))
      const files=extract('-tf','-').toString().trim().split('\n').filter(f=>!f.endsWith('/'))
      for(const f of files)assert(['app','.dockerenv','dev/console','etc/hosts','etc/hostname','etc/mtab','etc/resolv.conf'].includes(f)||
        /^lib(?:64)?\/(?:[^/]+\/)?(?:ld-linux-.*\.so\.\d+|lib[cmz]\.so\.\d+)$/.test(f),f)
      const processes=text('top',id,'-eo','pid,ppid,comm').split('\n').length-1
      assert.equal(processes,1)
      text('stop','-t','5',id)
      assert.equal(text('inspect','-f','{{.State.ExitCode}}',id),'0')
      assert.equal(text('diff',id),'')
      proof.images.push({target,platform,sha256,files,processes,image,result,exit:0})
      console.log('Passed',target,sha256)
    }finally{
      if(id)text('rm','-f',id)
      if(text('image','ls','-q',tag))text('image','rm',tag)
    }
  }
  return proof
}
