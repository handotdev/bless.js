import { styles } from './dev-overlay-styles.mjs'
import { browserIssue, browserFrame, originalLocation } from './dev-browser-issue.mjs'

const icons = {
  copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
  alert: '<circle cx="12" cy="12" r="9.5"/><path d="M12 7.5V13m0 3v.25"/>',
  file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zm0 0v7h7M10 12l-2.5 2.5L10 17m4-5 2.5 2.5L14 17"/>',
  wrap: '<path d="M3 5h18M3 11h14a3.5 3.5 0 0 1 0 7h-5m3-3-3 3 3 3M3 18h4"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  terminal: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="m6 9 3 3-3 3m6 0h5"/>',
  bulb: '<path d="M9 17c0-3-4-4-4-9a7 7 0 0 1 14 0c0 5-4 6-4 9zm1 4h4"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>'
}

function icon(name, size = 16) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none">${icons[name]}</svg>`
}

function template() {
  const logo = `<svg aria-hidden="true" viewBox="0 0 260 240" width="20" height="19" fill="currentColor">
    <path d="M8 78C-10 37 10 5 45 5C84 5 96 52 106 88C130 179 151 194 182 180C169 214 148 236 122 236C80 236 47 162 8 78Z"/>
    <path d="M132 119C125 91 142 48 170 21C198 -6 241 2 254 30C267 59 253 83 234 110L202 154C180 183 144 168 132 119Z"/>
  </svg>`
  return `<style>${styles}</style>
    <button id="reopen" class="badge" aria-label="Show errors" hidden>${logo}<span></span>${icon('up')}</button>
    <dialog id="__bless_issue" aria-labelledby="title" aria-describedby="kind code message">
      <div class="panel">
        <header>
          <div class="group label">${icon('alert', 17)}<span id="kind"></span><code id="code"></code></div>
          <div class="group actions">
            <button id="copy" aria-label="Copy error">${icon('copy')}Copy error</button>
            <button id="minimize" aria-label="Minimize error" aria-keyshortcuts="Escape" title="Minimize error (Esc)">${icon('close', 19)}</button>
          </div>
        </header>
        <main>
          <h2 id="title" tabindex="-1" autofocus></h2>
          <p id="message"></p>
          <div class="source">
            <div class="bar">
              <div class="place">${icon('file', 17)}<code id="location"></code></div>
              <button id="path" aria-label="Copy location" title="Copy location">${icon('copy', 15)}</button>
              <span class="caption">Compiled JS</span>
              <button id="wrap" aria-label="Wrap lines" title="Wrap lines">${icon('wrap', 16)}</button>
            </div>
            <div id="frame" tabindex="0" role="region" aria-label="Code excerpt"></div>
          </div>
          <div class="tip"><h3>${icon('bulb', 17)}How to fix</h3><p id="hint"></p></div>
          <details id="stack">
            <summary>${icon('layers', 17)}Call stack <small></small>${icon('right')}</summary>
            <ol></ol>
            <details id="framework">
              <summary>${icon('right')}<span></span></summary>
              <ol></ol>
            </details>
          </details>
          <details id="debug">
            <summary>${icon('terminal', 17)}<span></span>${icon('right')}</summary>
            <pre></pre>
          </details>
          <div id="manual" hidden>
            <p id="instructions">Clipboard unavailable. Copy the selected text manually.</p>
            <textarea readonly aria-label="Error details" aria-describedby="instructions"></textarea>
          </div>
          <span class="sr" role="status"></span>
        </main>
      </div>
      <footer>
        <div class="group brand">${logo}Vessel</div>
        <div class="group" id="watch"></div>
        <div class="group" id="pager">
          <button id="prev" aria-label="Previous error" title="Previous error (Left arrow)">${icon('left')}</button>
          <span id="count"></span>
          <button id="next" aria-label="Next error" title="Next error (Right arrow)">${icon('right')}</button>
        </div>
      </footer>
    </dialog>`
}

function category(issue) {
  return { build: 'Build error', server: 'Server error', client: 'Runtime error' }[issue.kind]
}

function position({ line, column }) {
  return line ? ':' + line + ':' + column : ''
}

function renderLocation(file, issue) {
  const source = issue.original ?? issue
  const pos = document.createElement('b')
  pos.textContent = position(source)
  const path = source.file || ''
  const start = path.lastIndexOf('/') + 1
  const directory = document.createElement('span')
  directory.textContent = path.slice(0, start)
  file.replaceChildren(directory, path.slice(start), pos)
}

function additional(issue) {
  if (issue.stack) return ['Call stack', issue.stack]
  if (issue.kind === 'server') return ['View the private error locally',
    'Restart the dev server with this command and reload the page.\n\nnpm run dev -- --debug\n\nThe exception message stays in your terminal.']
  return []
}

function reportText(issue) {
  const { title, message, file, hint, code, frame, original } = issue
  const context = frame?.map(row => (row.number === issue.line ? '> ' : '  ') + row.number + ' | ' + row.text).join('\n')
  return [
    'Vessel · ' + category(issue) + (code ? ' (' + code + ')' : ''),
    title, message, original && original.file + position(original),
    file && (issue.kind === 'client' ? 'Compiled JS · ' : '') + file + position(issue),
    context, hint, ...additional(issue)
  ].filter(Boolean).join('\n\n')
}

function codeText(row, text) {
  const tokens = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:const|let|var|function|async|await|return|throw|new|export|default|if|else|try|catch)\b|[\w$]+(?=\()/g
  let end = 0
  for (const match of text.matchAll(tokens)) {
    const part = document.createElement('span')
    part.textContent = match[0]
    row.append(text.slice(end, match.index), part)
    end = match.index + match[0].length
    part.className = /^["']/.test(match[0]) ? 'string' : text[end] === '(' ? 'function' : 'keyword'
  }
  row.append(text.slice(end))
}

function renderFrame(element, issue) {
  element.replaceChildren()
  element.hidden = !issue.frame?.length
  if (element.hidden) return
  const listing = document.createElement('div')
  listing.className = 'listing'
  const label = number => issue.original?.lines ? String(issue.original.lines[number] ?? '') : String(number)
  const digits = Math.max(...issue.frame.map(row => label(row.number).length))
  for (const { number, text } of issue.frame) {
    const row = document.createElement('div')
    row.className = 'row'
    const gutter = document.createElement('span')
    gutter.className = 'num'
    gutter.textContent = label(number).padStart(digits)
    const code = document.createElement('span')
    row.append(gutter, code)
    if (number === issue.line) {
      row.classList.add('fault')
      const offset = issue.column - 1
      const token = document.createElement('mark')
      token.textContent = text.slice(offset).match(/^[\w$]+|^./u)?.[0] || ' '
      codeText(code, text.slice(0, offset))
      code.append(token)
      codeText(code, text.slice(offset + token.textContent.length))
    } else codeText(code, text)
    listing.append(row)
  }
  element.append(listing)
  centerFault(element)
}

function centerFault(element) {
  const token = element.querySelector('mark')
  if (!token) return
  element.scrollLeft = token.offsetLeft - element.clientWidth / 2
  element.scrollTop = token.offsetTop - element.clientHeight / 2
}

function renderStack(details, issue) {
  details.querySelector('small').textContent = issue.frames.length
  const own = details.querySelector('ol')
  const framework = details.querySelector('details')
  const internal = framework.querySelector('ol')
  own.replaceChildren()
  internal.replaceChildren()
  const origin = issue.file + position(issue)
  for (const { fn, file, location } of issue.frames) {
    const row = document.createElement('li')
    const name = document.createElement('span')
    name.textContent = fn || '(anonymous)'
    const path = document.createElement('code')
    path.textContent = location === origin && issue.original
      ? issue.original.file + position(issue.original) : location
    row.append(name, path)
    // The app- entry is the dev bootstrap. It contains no application code.
    const group = file.startsWith('app-') ? internal : own
    group.append(row)
  }
  const count = internal.childElementCount
  framework.hidden = !count
  framework.querySelector('span').textContent = count === 1 ? '1 framework frame' : count + ' framework frames'
}

// Keep the panel independent of React. Even a broken root or module import
// must leave the developer able to read, copy and recover from the error.
function panel() {
  const host = document.createElement('div')
  const shadow = host.attachShadow({ mode: 'open' })
  // Only static markup enters the HTML parser. Treat every error field as text.
  shadow.innerHTML = template()
  const get = selector => shadow.querySelector(selector)
  const modal = get('dialog')
  const badge = get('#reopen')
  const status = get('[role=status]')
  const manual = get('#manual')
  const stack = get('#stack')
  const debug = get('#debug')
  const frame = get('#frame')
  const wrap = get('#wrap')
  wrap.setAttribute('aria-pressed', String(matchMedia('(max-width: 540px)').matches))
  let issues = [], index = 0, prior, timer, copyId = 0

  function resetCopy() {
    clearTimeout(timer)
    ++copyId
    manual.hidden = true
    get('textarea').value = ''
    status.textContent = ''
    get('#copy').innerHTML = icon('copy') + 'Copy error'
    get('#path').innerHTML = icon('copy')
    get('.done')?.classList.remove('done')
  }

  async function copy(button, value) {
    resetCopy()
    const id = copyId
    try {
      await navigator.clipboard.writeText(value)
      if (id !== copyId) return
      button.classList.add('done')
      button.innerHTML = icon('check') + (button.id === 'copy' ? 'Copied' : '')
      status.textContent = button.id === 'copy' ? 'Error copied' : 'Location copied'
      timer = setTimeout(resetCopy, 1800)
    } catch {
      if (id !== copyId) return
      manual.hidden = false
      const field = get('textarea')
      field.value = value
      field.focus()
      field.select()
      field.scrollIntoView({ block: 'nearest' })
      status.textContent = get('#manual p').textContent
    }
  }

  function draw() {
    resetCopy()
    const issue = issues[index]
    get('#kind').textContent = category(issue)
    get('#code').textContent = issue.code === 'Error' ? '' : issue.code || ''
    get('#title').textContent = issue.title
    get('#message').textContent = issue.message
    get('#message').hidden = !issue.message
    get('.source').hidden = !issue.file
    renderLocation(get('#location'), issue)
    get('.caption').hidden = issue.kind !== 'client'
    wrap.hidden = !issue.frame?.length
    get('.tip').hidden = !issue.hint
    get('#hint').textContent = issue.hint || ''
    const [label, detail] = additional(issue)
    stack.hidden = !issue.frames
    stack.open = false
    get('#framework').open = false
    debug.hidden = issue.kind !== 'server'
    debug.open = false
    if (issue.frames) renderStack(stack, issue)
    if (!debug.hidden) {
      get('#debug span').textContent = label
      get('#debug pre').textContent = detail
    }
    get('#count').textContent = (index + 1) + ' of ' + issues.length
    get('#pager').hidden = issues.length === 1
    get('#reopen span').textContent = issues.length === 1 ? '1 error' : issues.length + ' errors'
    renderFrame(frame, issue)
    get('main').scrollTop = 0
    if (modal.open) status.textContent = get('#count').textContent + '. ' + issue.title
  }

  function open() {
    if (modal.open) return
    if (document.activeElement !== host) prior = document.activeElement
    badge.hidden = true
    // The starter sets its theme on main. Other apps can set a document theme
    // or let the browser choose the system scheme.
    const theme = document.querySelector(':is(html, body, main):is([data-theme=dark], [data-theme=light])')?.dataset.theme
    const root = document.documentElement
    host.style.colorScheme = theme || (root.matches('.light') ? 'light' : root.matches('.dark, .night') ? 'dark' : 'light dark')
    if (!host.isConnected) document.body.append(host)
    modal.showModal()
    centerFault(frame)
  }

  function close() {
    resetCopy()
    modal.close()
    if (prior?.isConnected && prior !== document.body) prior.focus?.({ preventScroll: true })
    badge.hidden = false
  }

  function step(delta) {
    index = (index + delta + issues.length) % issues.length
    draw()
  }

  get('#copy').onclick = event => copy(event.currentTarget, reportText(issues[index]))
  get('#path').onclick = event => copy(event.currentTarget, get('#location').textContent)
  wrap.onclick = () => {
    wrap.setAttribute('aria-pressed', String(wrap.getAttribute('aria-pressed') !== 'true'))
    centerFault(frame)
  }
  get('#prev').onclick = () => step(-1)
  get('#next').onclick = () => step(1)
  get('#minimize').onclick = close
  badge.onclick = open
  modal.oncancel = event => { event.preventDefault(); close() }
  modal.onkeydown = event => {
    event.stopPropagation()
    if (issues.length < 2 || event.target.closest('textarea, #frame') ||
        event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    if (event.key === 'ArrowLeft') step(-1)
    if (event.key === 'ArrowRight') step(1)
  }

  return {
    show(next) {
      issues = next
      index = 0
      draw()
      open()
    },
    add(issue) {
      if (issues.some(other => other.title === issue.title && other.message === issue.message &&
          other.stack === issue.stack && other.code === issue.code)) return
      issues = [issue, ...issues.slice(0, 9)]
      index = 0
      draw()
      open()
      if (!issue.file || issue.file.startsWith('app-')) return
      originalLocation(issue).then(source => {
        if (!source?.file) return
        issue.original = source
        if (issues[index] === issue) {
          renderLocation(get('#location'), issue)
          renderStack(stack, issue)
          renderFrame(frame, issue)
        }
      })
      browserFrame(issue).then(rows => {
        if (!rows) return
        issue.frame = rows
        if (issues[index] === issue) {
          wrap.hidden = false
          renderFrame(frame, issue)
        }
      })
    },
    watch(connected) {
      get('#watch').textContent = connected ? 'Watching for changes' : 'Server disconnected'
      get('#watch').classList.toggle('offline', !connected)
    },
    clear() {
      if (modal.open) close()
      host.remove()
      prior = undefined
      issues = []
    }
  }
}

export function createOverlay() {
  let ui, connected = true
  function display() {
    ui ??= panel()
    ui.watch(connected)
    return ui
  }
  function report(error, fallback, type) {
    display().add(browserIssue(error, fallback, type))
  }
  window.addEventListener('error', event => {
    if (event.error || event.message) report(event.error, event.message)
  })
  window.addEventListener('unhandledrejection', event => report(event.reason, '', 'Unhandled rejection'))
  return {
    report,
    show(issues) {
      if (issues?.length) display().show(issues)
      else ui?.clear()
    },
    watch(value) {
      connected = value
      ui?.watch(value)
    }
  }
}
