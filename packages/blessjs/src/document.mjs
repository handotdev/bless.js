import { escapeHTML, escapeJSON } from './serialize.mjs'

// A route from another build can import a different copy of React. Browsers
// running older clients send Fetch Metadata but no build ID. Keep plain
// programmatic navigation reads working without either header.
export function needsDocument(manifest, build, destination) {
  if (manifest.dev) return false
  return build == null ? destination === 'empty' : build !== manifest.id
}

// Clients without a build check already open the destination with a GET
// when a successful response has no route. Never ask them to repeat a POST.
export function documentFallback(actionData) {
  return actionData ? { error:{ status:422, title:'Check your form', detail:actionData.error } } : { reload:true }
}

export function htmlDocument(markup, state, manifest, route) {
  return prepareDocument(manifest, route)(markup, state)
}

// Share build metadata and asset tags across renders of a single route.
// The caller appends the already validated loader JSON for each page.
export function preparePage(manifest, route, options) {
  const info = { build: manifest.id, route: route.browser, index: manifest.index, ...options }
  const prefix = JSON.stringify(info).slice(0, -1) + ',"data":'
  return route.stream ? { prefix, start:documentStart(manifest, route) } : { prefix, document:prepareDocument(manifest, route) }
}

function assetURL(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || /[\\\x00-\x1f\x7f]/.test(path))
    throw new TypeError('Expected a local browser asset path.')
  return escapeHTML(path)
}

// The embedded runtime can reuse the static asset tags for a warm route.
// React metadata, body markup and the hydration snapshot remain per request.
export const leadingMetadata = /^(?:(?:<title>[^<]*<\/title>|<meta [^>]*\/?>|<link [^>]*\/?>))+/i
export function documentStart(manifest, route) {
  const css = route.browser.css.map(path => `<link rel="stylesheet" data-bless-css href="${assetURL(path)}">`).join('')
  const boot = route.browser.islands ? route.js[0] : manifest.boot
  const preload = route.js.filter(path => path !== boot).map(path => `<link rel="modulepreload" href="${assetURL(path)}">`).join('')
  const scripts = route.js.length ? preload + `<script src="${assetURL(boot)}" type="module"` : ''
  return (head, nonce = '') => {
    const tags = scripts ? scripts + nonce + '></script>' : ''
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}${css}${tags}</head><body><div id="bless">`
  }
}

export function documentEnd(escaped, nonce = '') {
  return `</div><script id="__bless" type="application/json"${nonce}>${escaped}</script></body></html>`
}

export function prepareDocument(manifest, route) {
  const start = documentStart(manifest, route)
  return (markup, state) => {
    let head = ''
    // React 19 places hoistable metadata at the start of the SSR fragment.
    markup = markup.replace(leadingMetadata, tags => {
      head = tags
      return ''
    })
    if (!route.js.length)
      return start(head) + markup + '</div></body></html>'
    return start(head) + markup + documentEnd(escapeJSON(state))
  }
}

const messages = {
  400: ['Invalid request', 'Check the address and submitted data, then try again.'],
  401: ['Sign in required', 'Sign in and open this page again.'],
  403: ['Access denied', 'Check your permissions and open this page directly on the site.'],
  404: ['Page not found', 'This address does not match an available page.'],
  405: ['Method not allowed', 'Use one of the methods listed in the Allow header.'],
  413: ['Request too large', 'Send a smaller request or fewer form fields.'],
  415: ['Unsupported form format', 'Use a supported HTML form encoding for this page.'],
  500: ['Something went wrong', 'This page could not be loaded. Try again or go home.'],
  503: ['Temporarily busy', 'Try again in a moment.'],
  504: ['Request timed out', 'The server took too long to respond.']
}

export function problemDetails(status, hint) {
  const [title, message] = messages[status] ?? ['Request failed', 'Check the request and try again.']
  const detail = hint || message
  return { status, title, detail }
}

export function problemDocument({ status, title, detail }, watch = '') {
  status = escapeHTML(status)
  title = escapeHTML(title)
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${status} · ${title}</title><style>body{color:#201f20;background:#fbf8f2;font:17px/1.5 system-ui;margin:12vh auto;padding:24px;max-width:620px}h1{font:500 clamp(34px,6vw,60px)/1.05 Georgia,serif;letter-spacing:-.04em;margin:.5em 0}p{white-space:pre-wrap;overflow-wrap:anywhere}a,b{color:#ab2326}a{margin-right:20px}</style></head><body><main><b>✦　${status}</b><h1>${title}</h1><p>${escapeHTML(detail)}</p><a href="/">Go home</a><a href="">Try again</a></main>${watch}</body></html>`
}
