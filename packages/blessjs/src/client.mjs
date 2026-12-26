import { Component, createElement as h, useLayoutEffect } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { Link } from './index.mjs'
import { FormPage } from './form-page.mjs'
import { pathname } from './match.mjs'
import { navigationIndex } from './nav-index.mjs'
import { createOverlay } from './dev-overlay.mjs'

// Revive each deferred field once, before React can retry a suspended render.
function revive(state) {
  if (__VESSEL_STREAMS__ && state?.deferred) for (const name of state.deferred)
    if (Object.hasOwn(state.data, name)) state.data[name] = Promise.resolve(state.data[name])
  return state
}
const initial = revive(JSON.parse(document.getElementById('__bless').textContent))
const overlay = __BLESS_DEV__ ? createOverlay() : null
const loadModules = route => Promise.all(route.modules.map(url => import(url)))
let positions = savedPositions()
let index, indexURL, active, serial = 0, pageKey = 0
let current = history.state?.__blessID ?? Date.now() + Math.random()
let activePath = location.pathname
let next = Math.max(Date.now(), current)
// A static host only has HTML. Let the browser follow links and restore
// scroll positions without first asking that host for a JSON snapshot.
if (!initial.static) {
  history.scrollRestoration = 'manual'
  history.replaceState({ ...history.state, __blessID: current }, '')
  const saved = positions.get(current)
  // Leave the page alone if someone scrolled it before this script ran.
  if (saved && !scrollX && !scrollY) window.scrollTo({ left: saved[0], top: saved[1], behavior: 'instant' })
}

// Keep positions for this tab so a refresh or a return from another site can
// restore them. Storage can be unavailable or hold unreadable data.
function savedPositions(fallback = new Map()) {
  try { return new Map(JSON.parse(sessionStorage.getItem('vessel:scroll'))) } catch { return fallback }
}

function savePositions() {
  remember()
  try { sessionStorage.setItem('vessel:scroll', JSON.stringify([...positions])) } catch {}
}

function remember() {
  if (positions.size >= 100 && !positions.has(current)) positions.delete(positions.keys().next().value)
  positions.set(current, [scrollX, scrollY])
}
if (!initial.static) {
  window.addEventListener('scroll', remember, { passive: true })
  window.addEventListener('pagehide', savePositions)
  // Pages visited since this one was cached have saved newer positions.
  window.addEventListener('pageshow', event => { if (event.persisted) positions = savedPositions(positions) })
}

function Failure({ status, title, detail }) {
  return h('main', { role: 'alert', style: { maxWidth: 600, margin: '12vh auto', padding: '0 24px', fontFamily: 'system-ui' } },
    h('title', null, title), h('strong', null, '✦　' + status),
    h('h1', null, title), h('p', null, detail),
    h(Link, { href: '/', style: { textDecoration: 'underline' } }, 'Go home'), ' · ',
    h(Link, { href: location.pathname + location.search, style: { textDecoration: 'underline' } }, 'Try again'))
}

class Boundary extends Component {
  state = { failed: false, fallback: null }
  static getDerivedStateFromError() { return { failed: true } }
  async componentDidCatch(error) {
    if (__BLESS_DEV__) overlay.report(error)
    const { sequence, errorRoute } = this.props
    if (!errorRoute) return
    try {
      const [fallback] = await Promise.all([loadModules(errorRoute), styles(errorRoute.css)])
      if (this.props.sequence === sequence) this.setState({ fallback })
    } catch { /* Keep the built-in failure page if the fallback cannot load. */ }
  }
  componentDidUpdate(prev) {
    if (prev.sequence !== this.props.sequence && this.state.failed) this.setState({ failed: false, fallback: null })
  }
  render() {
    if (this.state.fallback) {
      return h(Screen, {
        parts: this.state.fallback, sequence: this.props.sequence,
        state: { route: this.props.errorRoute,
          data: { status: 500, title: 'Something went wrong', detail: 'This page could not be loaded. Try again or go home.' } }
      })
    }
    if (this.state.failed) return h(Failure, { status: 500, title: 'This page could not be displayed', detail: 'Try again or return home.' })
    return this.props.children
  }
}

function Screen({ parts, state, error, sequence, reset, move }) {
  const { data, route, errorRoute } = state
  useLayoutEffect(() => {
    document.documentElement.dataset.blessReady = 'true'
    for (const link of document.querySelectorAll('link[data-bless-css]')) {
      if (route.css.includes(link.getAttribute('href'))) link.media = 'all'
      else link.remove()
    }
    document.querySelector('title[data-bless-fallback]')?.remove()
    if (!document.title) {
      const title = document.createElement('title')
      title.dataset.blessFallback = ''
      title.textContent = document.querySelector('h1')?.textContent || 'Bless'
      document.head.append(title)
    }
    if (!move) return
    const heading = document.querySelector('main h1, main [data-focus], h1, [role=alert]') || document.querySelector('main')
    if (heading instanceof HTMLElement) {
      if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
    let target
    try { target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))) } catch {}
    if (target) target.scrollIntoView()
    else window.scrollTo({ left: move[0], top: move[1], behavior: 'instant' })
  }, [sequence])
  let content = error ? h(Failure, error) :
    __VESSEL_FORMS__ && route.action ? h(FormPage, { Page:parts.at(-1).default, data, actionData:state.actionData,
      limit:__VESSEL_UPLOADS__ && route.multipart && state.maxBodyBytes, navigate, key:reset }) :
      h(parts.at(-1).default, { data, key: reset })
  for (let i = parts.length - 2; i >= 0; i--) content = h(parts[i].default, null, content)
  return h(Boundary, { sequence, errorRoute }, content)
}

async function fetchIndex(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error()
  return response.json()
}

function readIndex(url) {
  if (indexURL !== url || !index) {
    indexURL = url
    index = fetchIndex(url).then(rows=>navigationIndex(rows,fetchIndex)).catch(() => {
      if (indexURL===url) index = null
      return null
    })
  }
  return index
}

async function styles(css) {
  await Promise.all(css.map(href => new Promise((resolve, reject) => {
    let link = document.querySelector('link[data-bless-css][href="' + href + '"]')
    if (link?.sheet) return resolve()
    if (!link) {
      link = document.createElement('link')
      link.rel = 'stylesheet'
      link.media = 'not all'
      link.dataset.blessCss = ''
      link.href = href
    }
    link.addEventListener('load', resolve, { once: true })
    link.addEventListener('error', () => { link.remove(); reject(Error()) }, { once: true })
    if (!link.isConnected) document.head.append(link)
  })))
}

let shown = initial
let parts, root
if (__BLESS_DEV__) overlay.show(initial.issues)
// An initial build or loader failure may have no React tree to hydrate.
if (initial.route) {
  try {
    parts = await loadModules(initial.route)
    root = hydrateRoot(document.getElementById('bless'), h(Screen, {
      parts, state: initial, sequence: 0, reset: 0
    }), __BLESS_DEV__ ? {
      onRecoverableError(error) {
        console.error(error)
        overlay.report(error, '', /hydrat/i.test(error.message) ? 'Hydration' : 'React')
      }
    } : undefined)
  } catch (error) {
    if (!__BLESS_DEV__) throw error
    overlay.report(error)
  }
}
if (!initial.static) readIndex(initial.index)

// Warm only a section's immutable URL map on intent. Never run a loader or
// import a prospective page just because the pointer crossed a link.
function anticipate(event) {
  const anchor = event.target.closest?.('a[data-bless-link]')
  if (!anchor || anchor.hasAttribute('download') || anchor.origin!==location.origin) return
  const path = pathname(anchor.pathname)
  if (path) void readIndex(shown.index).then(match=>match?.(path))
}
if (!initial.static) {
  document.addEventListener('pointerover', anticipate)
  document.addEventListener('focusin', anticipate)
}

function enter(url, mode) {
  if (mode === 'refresh') return null
  remember()
  activePath = url.pathname
  if (mode === 'pop') {
    current = history.state?.__blessID ?? ++next
    if (location.href !== url.href) history.replaceState({ ...history.state, __blessID: current }, '', url)
    return positions.get(current) ?? [0,0]
  }
  current = ++next
  history.pushState({ __blessID: current }, '', url)
  return [0,0]
}

async function navigate(url, mode = 'push', body) {
  active?.abort()
  active = new AbortController()
  const { signal } = active
  const sequence = ++serial
  const main = document.getElementById('bless')
  main.setAttribute('aria-busy', 'true')
  let error, nextParts, snapshot, dest = url
  try {
    const match = __VESSEL_FORMS__ && body ? null : await readIndex(shown.index)
    if (signal.aborted) return
    const path = pathname(url.pathname)
    const result = path ? await match?.(path) : undefined
    const route = __VESSEL_FORMS__ && body ? shown.route : result?.route
    if (signal.aborted) return
    if ((result === undefined && mode !== 'refresh') || (route && !route.modules)) {
      // A public file or API route can shadow a dynamic page. Hand it to
      // the browser once, without executing the page or issuing a data GET.
      if (mode === 'push') location.assign(url)
      else location.replace(url)
      return
    }
    const init = { headers: { Accept: 'application/vnd.bless+json' }, signal, credentials: 'same-origin' }
    if (!__BLESS_DEV__) init.headers['X-Vessel-Build'] = initial.build
    if (__VESSEL_FORMS__ && body) Object.assign(init, { method:'POST', body })
    const data = fetch(url, init)
    const prediction = route && loadModules(route).catch(() => null)
    // Start downloads on a real visit. Only the authoritative snapshot below
    // can activate these links. A failed prediction can be retried there.
    if (route?.css) void styles(route.css).catch(() => {})
    const response = await data
    if (response.redirected) {
      dest = new URL(response.url)
      if (__VESSEL_FORMS__ && body && (dest.pathname !== url.pathname || dest.search !== url.search)) mode = 'push'
      if (dest.origin !== location.origin) { if (!signal.aborted) location.assign(dest); return }
    }
    if (!response.headers.get('content-type')?.includes('application/json')) {
      if (response.ok) { if (!signal.aborted) location.assign(dest); return }
      error = { status: response.status, title: response.status === 404 ? 'Page not found' : 'Request failed', detail: 'Check this address or return home.' }
    } else {
      snapshot = revive(await response.json())
      if (response.headers.get('X-Bless-Redirect') === '1' && typeof snapshot.redirect === 'string') {
        const target = new URL(snapshot.redirect, location.href)
        if (!['http:', 'https:'].includes(target.protocol)) throw Error()
        if (!signal.aborted) {
          if (mode === 'push') location.assign(target)
          else location.replace(target)
        }
        return
      }
      // During rollback an older server can return a full snapshot from a
      // different module graph. Check before loading any of its components.
      if (!__BLESS_DEV__ && (snapshot.reload || (snapshot.route && snapshot.build !== initial.build))) {
        if (signal.aborted) return
        if (snapshot.actionData?.error) {
          error = { status:422, title:'Check your form', detail:snapshot.actionData.error }
        } else {
          // A fragment-only location change would leave the old scripts alive.
          if (dest.pathname === location.pathname && dest.search === location.search) dest.hash = ''
          if (mode === 'push') location.assign(dest)
          else location.replace(dest)
          return
        }
      } else error = snapshot.error
      if (!error && !snapshot.route) { if (!signal.aborted) location.assign(dest); return }
    }
    if (signal.aborted) return
    if (!error) {
      // A custom error page or a newer build can supersede a pending import.
      const page = snapshot.route
      const same = route && route.modules.join(' ') === page.modules.join(' ')
      const modules = same ? prediction.then(parts => parts ?? loadModules(page)) : loadModules(page)
      ;[nextParts] = await Promise.all([modules, styles(page.css)])
    }
  } catch (cause) {
    if (__BLESS_DEV__ && !signal.aborted && snapshot?.route) {
      overlay.report(cause)
      return
    }
    error = __VESSEL_FORMS__ && body
      ? { status:'Offline', title:'Could not confirm your submission', detail:'Check the page before submitting again.' }
      : { status:'Offline', title:'Could not open this page', detail:'Check your connection and try again.' }
  } finally {
    if (!signal.aborted) main.removeAttribute('aria-busy')
  }
  if (signal.aborted || sequence !== serial) return
  if (__BLESS_DEV__) {
    overlay.show(snapshot?.issues)
    // Keep the last successful render and any unsaved form state on a bad edit.
    if ((mode === 'refresh' || body) && snapshot?.issues?.length) return
  }
  if (!error) {
    shown = snapshot
    parts = nextParts
    readIndex(snapshot.index)
  }
  // Activating a route can move an unchanged layout dependency to a shared
  // chunk. Reconcile registered families before mounting the new page too.
  const move = enter(dest, mode)
  if (mode !== 'refresh') pageKey++
  const screen = h(Screen, { parts, state:shown, error, sequence, reset:pageKey, move })
  if (__BLESS_DEV__ && !error) globalThis.__blessRefresh.perform(() => root.render(screen))
  else root.render(screen)
}

if (!initial.static) document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.shiftKey || event.ctrlKey || event.altKey) return
  const anchor = event.target.closest?.('a[data-bless-link]')
  if (!anchor || anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return
  const url = new URL(anchor.href)
  if (url.origin !== location.origin || (url.hash && url.pathname === location.pathname && url.search === location.search)) return
  event.preventDefault()
  void navigate(url)
})
if (!initial.static) window.addEventListener('popstate', event => {
  // Native hash links (including skip links) can dispatch popstate; they
  // already scroll and focus without running the loader or changing pages.
  const id = event.state?.__blessID
  if (location.pathname === activePath && (id == null || id === current)) {
    active?.abort()
    serial++
    document.getElementById('bless').removeAttribute('aria-busy')
    if (id == null) {
      remember()
      current = ++next
      history.replaceState({ ...history.state, __blessID: current }, '')
    }
    return
  }
  void navigate(new URL(location.href), 'pop')
})

if (__BLESS_DEV__) {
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

  async function watch() {
    let id = initial.edit ?? initial.build
    while (true) {
      try {
        const route = shown.route?.id ?? ''
        const response = await fetch('/_bless/dev?since=' + id + '&route=' + encodeURIComponent(route))
        const event = await response.json()
        overlay.watch(!event.closed)
        if (event.closed) return
        if (event.id === id) continue
        id = event.id
        if (event.issues?.length) overlay.show(event.issues)
        else if (!root) {
          // Recover with a GET even if the failed document came from a native POST.
          if (initial.submitted) location.replace(location.origin + location.pathname + location.search)
          else location.reload()
          return
        } else {
          await predict(shown, event.hint, readIndex)
          await navigate(new URL(location.href), 'refresh').catch(error => overlay.report(error))
        }
      } catch {
        overlay.watch(false)
        await new Promise(resolve => setTimeout(resolve, 500))
      }
    }
  }
  void watch()
}
