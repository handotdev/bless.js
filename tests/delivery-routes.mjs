import assert from 'node:assert/strict'
import { command } from './support.mjs'

// Compare the public explanation with the exact files in this build.
// The browser check then verifies that this is what a direct visit fetched.
export function deliveryRoutes(app,bin,graph,env) {
  const modes={'/':'html','/tempo':'islands','/search':'full'}
  const routes={}
  for (const [path,mode] of Object.entries(modes)) {
    const route=graph.routes.find(r=>r.pattern===path)
    const {browser}=JSON.parse(command(app,['explain',path,'--json'],env,bin)).build
    assert.equal(browser.mode,mode)
    const assets=route.js.map(path=>{
      const info=graph.assets.find(asset=>asset.path===path)
      return [path,info.compressed?info.gzip:info.bytes]
    })
    assert.equal(browser.wireBytesWithGzip,assets.reduce((n,[,bytes])=>n+bytes,0))
    routes[path]={mode,bytes:browser.wireBytesWithGzip,scripts:Object.fromEntries(assets)}
  }
  assert.equal(routes['/'].bytes,0)
  return routes
}
