import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'

export const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')

export function prepare(dir) {
  mkdirSync(dir,{recursive:true})
  mkdirSync(join(dir,'public'),{recursive:true})
  writeFileSync(join(dir,'public/banner.txt'),'Bless test · isolated\n'.repeat(1024))
  cpSync(join(import.meta.dirname,'stress/app'), join(dir,'app'),{recursive:true})
  cpSync(join(import.meta.dirname,'../../tests/fixture/tsconfig.json'),join(dir,'tsconfig.json'))
  writeFileSync(join(dir,'package.json'),JSON.stringify({name:'stress',type:'module',private:true}))
}

export async function withStressApp(test) {
  const base = resolve(import.meta.dirname,'../../.work')
  mkdirSync(base,{recursive:true})
  const work = mkdtempSync(join(base,'stress-'))
  const scratch = mkdtempSync(join(tmpdir(),'bless-check-'))
  try {
    const binary = process.argv.find(v=>v.startsWith('--binary='))?.slice(9)
    const file = binary ? resolve(binary) : join(work,'dist','stress')
    if (!binary) {
      prepare(work)
      execFileSync(process.execPath,[resolve(import.meta.dirname,'../../packages/blessjs/bin/bless.mjs'),'build','--standalone'],{cwd:work})
    }
    const evidence = { at:new Date().toISOString(), sha256:hash(file), cases:[] }
    const check = label => { evidence.cases.push(label); console.log('✓',label) }
    await test(file,scratch,check)
    const out = process.argv.find(v=>v.startsWith('--out='))?.slice(6)
    if (out) writeFileSync(out,JSON.stringify(evidence,null,2)+'\n',{flag:'wx'})
  } finally {
    rmSync(work,{force:true,recursive:true})
    rmSync(scratch,{force:true,recursive:true})
  }
}
