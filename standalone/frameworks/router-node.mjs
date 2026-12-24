// A second React Router production adapter. This uses the official Node
// request listener and skips the access logger in react-router-serve.
import {createServer} from 'node:http'
import {readFileSync,readdirSync} from 'node:fs'
import {join,relative} from 'node:path'
import {createRequestListener} from '@react-router/node'
import * as build from './build/server/index.js'

const assets=new Map()
const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml',ico:'image/x-icon',json:'application/json'}
const folder='build/client'
for(const entry of readdirSync(folder,{recursive:true,withFileTypes:true})){
  if(!entry.isFile())continue
  const file=join(entry.parentPath,entry.name),name='/'+relative(folder,file)
  const type=types[name.split('.').pop()]??'application/octet-stream'
  assets.set(name,{type,body:readFileSync(file)})
}
const handle=createRequestListener({build,mode:'production'})
createServer((request,response)=>{
  const entry=assets.get(request.url.split('?')[0])
  if(entry&&(request.method==='GET'||request.method==='HEAD')){
    response.setHeader('Content-Type',entry.type)
    response.setHeader('Content-Length',entry.body.length)
    response.setHeader('Cache-Control','public, max-age=0')
    response.end(request.method==='HEAD'?undefined:entry.body)
    return
  }
  handle(request,response)
}).listen(Number(process.env.PORT),'127.0.0.1')
