// Same private workflow for local Mac and disconnected Linux builds.
// The caller supplies the OS process counters and how results are saved.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {gzipSync} from 'node:zlib'
import {round,stats} from '../../bench/http.mjs'
import {order} from '../../bench/options.mjs'
import {processCost} from '../../bench/report.mjs'
import {shopStats} from '../bench/shop-traffic.mjs'
import {catalog,customers} from '../frameworks/store-traffic.mjs'
import {hash} from '../vessel/shared.mjs'

// Compare actual saved lists on disk with the isolated clients' expected
// state. Session values and even their digests stay out of the report.
export function verifyStore(dir,expected){
  const db=new DatabaseSync(join(dir,'.data/shop.sqlite'),{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
    assert.equal(db.prepare('PRAGMA user_version').get().user_version,1)
    assert.deepEqual(db.prepare('SELECT slug FROM releases ORDER BY rowid').all().map(r=>r.slug),catalog.map(r=>r.slug))
    const privateLists=new Map(expected.map(row=>[row.id,row.list]))
    assert.equal(privateLists.size,expected.length)
    const query=db.prepare('SELECT slug FROM picks WHERE session=? ORDER BY rowid DESC')
    for(const {id} of db.prepare('SELECT id FROM sessions').all()){
      const key=hash(id)
      assert.deepEqual(query.all(id).map(r=>r.slug),privateLists.get(key))
      assert(privateLists.delete(key))
    }
    assert.equal(privateLists.size,0)
    return expected.length
  }finally{db.close()}
}

async function block(index,id,clients,s,{config,counters,snapshot,onBlock}){
  const group=customers(s,clients)
  async function issue(count){
    const start=performance.now()
    const data=await Promise.all(Array.from({length:clients},async(_,lane)=>{
      const rows=[]
      for(let i=0;i<count/clients;i++)rows.push(await group.step(lane,start))
      return rows
    }))
    return {ms:round(performance.now()-start),rows:data.flat()}
  }
  try{
    await group.init()
    await issue(config.warmup)
    const beforeUsers=await group.check()
    const begin=counters(),before=snapshot(s.pid)
    const {ms,rows}=await issue(config.samples)
    const after=snapshot(s.pid),end=counters()
    const afterUsers=await group.check()
    assert.deepEqual(afterUsers.map(u=>u.id),beforeUsers.map(u=>u.id))
    const cost=processCost({ms,before,after})
    assert(cost.stable && cost.processes===1 && cost.cpuMs>0)
    const traffic=shopStats(rows)
    assert.equal(traffic.count,config.samples)
    for(const k of ['add','remove'])assert.equal(traffic.counts[k],config.samples/10)
    const file=['samples',index,id,clients].join('-')+'.json.gz'
    const bytes=gzipSync(JSON.stringify(rows),{level:1})
    const sample=hash(bytes)
    const row={index,id,clients,ms,begin,end,before,after,cost,busy:round(100*(1-(end.totals[0]-begin.totals[0])/(end.totals[1]-begin.totals[1]))),file,sample,
      traffic,bytes:stats(rows.map(r=>r[6])),rate:round(1000*traffic.count/ms)}
    await onBlock(row,bytes)
    return afterUsers
  }finally{group.close()}
}

export async function measureStores(options){
  const {config,apps,serve,onServer}=options
  for(let index=0;index<config.rounds;index++){
    for(const id of order(config.arms,index)){
      const row={index,id}
      row.sessions=await serve(apps[id],index+'-'+id,async s=>{
        row.argv=s.argv
        row.ready=s.readyMs
        const expected=[]
        for(const n of order(config.clients,index))expected.push(...await block(index,id,n,s,options))
        return expected
      })
      assert.equal(row.sessions,33)
      await onServer(row)
    }
  }
}
