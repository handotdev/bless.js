import { pathname } from './match.mjs'

// Update the existing predictor for a plain edit to the page still on
// screen. Never predict a different route, activation or structural change.
// navigate() still fetches the loader, applies redirects and verifies the
// authoritative module list before committing code and data together.
async function predict(shown, hint, readIndex) {
  const path = pathname(location.pathname)
  if (!path || !hint || hint.id !== shown.route.id) return
  const lookup = await readIndex(shown.index)
  const hit = await lookup?.(path)
  if (hit?.route?.pattern === shown.route.pattern) hit.route.modules = hint.modules
}

export async function watch(initial, current, readIndex, navigate) {
  let id = initial.edit ?? initial.build
  while (true) {
    try {
      const route = current().route.id
      const response = await fetch('/_bless/dev?since=' + id + '&route=' + encodeURIComponent(route))
      const event = await response.json()
      if (event.closed) return
      if (event.id === id) continue
      id = event.id
      document.getElementById('__bless_issue')?.remove()
      if (event.error) {
        const issue = document.createElement('aside')
        issue.id = '__bless_issue'
        issue.setAttribute('role', 'alert')
        issue.style.cssText = 'position:fixed;inset:auto 16px 16px;z-index:2147483647;background:#411d1e;color:#fff5ec;border-radius:12px;font:15px/1.6 system-ui;padding:18px;white-space:pre-wrap'
        issue.textContent = '✦ Vessel  ·  ' + event.error
        document.body.append(issue)
      } else {
        await predict(current(), event.hint, readIndex)
        await navigate(new URL(location.href), 'refresh')
      }
    } catch { await new Promise(resolve => setTimeout(resolve, 500)) }
  }
}
