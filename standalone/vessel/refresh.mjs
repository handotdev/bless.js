// Dev server experiments. Hints contain only the public chunk names of
// the open page. Never include data, private files or source text. The
// original navigation and loader still decide what gets rendered.
import {replace} from './shared.mjs'
export const variants=['normal','preload','import']
const start=`          const assets = event.route
          const same = assets && assets.id === shown.route.id && ticket === serial
          const hints = []`
const preload=`          if (same) for (const url of assets.modules) {
            if (shown.route.modules.includes(url)) continue
            const link = document.createElement('link')
            link.rel = 'modulepreload'
            link.href = url
            document.head.appendChild(link)
            hints.push(link)
          }
          try { await navigate(new URL(location.href), 'refresh') }
          finally { for (const link of hints) link.remove() }`
const ahead=`          if (same) void loadModules(assets).catch(() => {})
          await navigate(new URL(location.href), 'refresh')`
export function refresh(arm,file,input){
  if(arm==='normal')return input
  let code=input
  if(file==='src/dev.mjs'){
    code=replace(code,"    notify(id, error = '') {",`    notify(id, error = '', routes) {
      changes.hints = routes ? new Map(routes.filter(r => r.browser).map(r =>
        [r.id, { id:r.id, modules:r.browser.modules }])) : undefined`)
    code=replace(code,"      const since = new URL(req.url, 'http://localhost').searchParams.get('since')",`      const query = new URL(req.url, 'http://localhost').searchParams
      const since = query.get('since')
      const route = query.get('route')`)
    code=replace(code,"json(req, res, 200, { id: changes.id, error: changes.error, closed: changes.closed })",`json(req, res, 200, { id: changes.id, error: changes.error, closed: changes.closed,
          route: since !== changes.id ? changes.hints?.get(route) : undefined })`)
    code=replace(code,'changes.notify(next.id)',"changes.notify(next.id, '', next.routes)")
  }
  if(file==='src/client.mjs'){
    code=replace(code,"        const response = await fetch('/_bless/dev?since=' + id)",`        const ticket = serial
        const response = await fetch('/_bless/dev?since=' + id + '&route=' + encodeURIComponent(shown.route.id))`)
    const body=arm==='preload'?start+'\n'+preload:start.split('\n').slice(0,2).join('\n')+'\n'+ahead
    code=replace(code,"        } else await navigate(new URL(location.href), 'refresh')",
      '        } else {\n'+body+'\n        }')
  }
  return code
}
