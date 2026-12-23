import { cpSync,mkdirSync,mkdtempSync,rmSync,copyFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { root,evidence,serve,json,execute } from '../tests/support.mjs'
const temp=mkdtempSync(join(root,'.work/shop-check-'))
const out=join(evidence,'shop')
const app=join(temp,'runout')
try {
  mkdirSync(out,{recursive:true})
  for (const name of ['app','lib','public','qa','tsconfig.json']) cpSync(join(root,'examples/shop',name),join(app,name),{recursive:true})
  mkdirSync(join(app,'.work'))
  copyFileSync(join(root,'node_modules/axe-core/axe.min.js'),join(app,'.work/axe.min.js'))
  for (const engine of ['blood','node']) {
    const server=await serve(app,{engine,mode:'dev',env:{...process.env,BLESS_TEST:'1',BLESS_SHOP_DB:join(temp,engine+'.sqlite')}})
    try {
      const port=new URL(server.url).port
      const result=execute(process.execPath,['qa/browser.mjs',engine,port],app)
      const dir=join(app,'.work/qa-'+engine)
      const report=json(join(dir,'report.json'))
      assert.deepEqual(report.issues,[])
      assert.ok(report.audits.length>=12)
      copyFileSync(join(dir,'report.json'),join(out,engine+'.json'))
      for (const image of report.images) copyFileSync(join(dir,image),join(out,image))
      console.log(result)
    } finally { await server.stop() }
  }
} finally { rmSync(temp,{recursive:true,force:true}) }
