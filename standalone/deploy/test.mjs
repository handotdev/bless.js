// Run only local builds. The test client is external to the serving image.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {prepare} from './prepare.mjs'
import {basename,join,resolve} from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

const here=import.meta.dirname
const root=resolve(here,'../..')
const [release='final',label='local-container']=process.argv.slice(2)
for(const x of [release,label])assert(/^[a-z0-9-]+$/.test(x))
const output=join(root,'standalone/evidence',label+'.json')
const work=mkdtempSync(join(root,'.work/deploy-'))
const stage=join(work,'context')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const docker=(...args)=>execFileSync('docker',args,{timeout:180000,maxBuffer:64*1024*1024})
const cli=(...args)=>docker(...args).toString().trim()
const testClient='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const flags=['--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user','65532:65532']
const record={at:new Date(),release,example:'dynamic-hello',recipe:sha(readFileSync(join(here,'Dockerfile'))),targets:[],passed:false}
try {
  prepare(stage,release,record.example)
  for(const arch of ['arm64','amd64']) {
    const platform='linux/'+arch,tag='bless-deployment-'+randomUUID()
    const port=arch==='arm64'?'8080':'8123'
    const sha256=sha(readFileSync(join(stage,arch,'app')))
    let id
    try {
      const image=cli('build','--network=none','--platform',platform,'-q','-t',tag,stage)
      id=cli('run','--platform',platform,...flags,'--network','none','-d',
        ...(arch==='arm64'?[]:['-e','PORT='+port]),tag)
      for(let i=0;!cli('logs',id).includes('READY '+port);i++) {
        if(i===50)throw Error('Startup failed')
        await wait(80)
      }
      const name='new-'+randomUUID()
      const result=JSON.parse(cli('run','--rm','--pull=never',...flags,'--network','container:'+id,
        testClient,'node','--input-type=module','-e',readFileSync(join(here,'verify.mjs'),'utf8'),port,name))
      assert.equal(result.count,2)
      assert(result.distinct)
      const tar=docker('export',id)
      const file=execFileSync('tar',['-xOf','-','app'],{input:tar,maxBuffer:16*1024*1024})
      assert.equal(sha(file),sha256)
      const files=execFileSync('tar',['-tf','-'],{input:tar,encoding:'utf8'}).trim().split('\n').filter(f=>!f.endsWith('/'))
      for(const f of files)assert(['app','.dockerenv','dev/console','etc/hosts','etc/hostname','etc/mtab','etc/resolv.conf'].includes(f) ||
        /^(?:lib|lib64)\/(?:[^/]+\/)?(?:ld-linux-.*\.so\.\d+|lib[cmz]\.so\.\d+)$/.test(f),f)
      cli('stop','-t','6',id)
      assert.equal(cli('inspect','-f','{{.State.ExitCode}}',id),'0')
      assert.equal(cli('diff',id),'')
      record.targets.push({platform,port,image,sha256,files,result,exit:0})
      console.log('Verified',platform,port,basename(stage),files.length,'runtime files')
    } finally {
      if(id) {
        cli('stop','-t','3',id)
        cli('rm',id)
      }
      if(cli('image','ls','-q',tag))cli('image','rm',tag)
    }
  }
  record.passed=true
} finally {
  rmSync(work,{recursive:true,force:true})
  writeFileSync(output,JSON.stringify(record,null,2)+'\n',{flag:'wx'})
}
