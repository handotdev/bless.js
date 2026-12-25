import { SourceMap } from 'node:module'
import { join, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { stripVTControlCharacters } from 'node:util'

// Only code and advice from this list can enter the default log. In particular,
// fetch() often wraps the useful network code inside a TypeError's cause.
const advice = new Map([
  ['ECONNREFUSED', 'Connection refused. Check the service address and whether it is running.'],
  ['ENOTFOUND', 'Host not found. Check the hostname and DNS.'],
  ['ETIMEDOUT', 'Connection timed out. Check the service and network.'],
  ['UND_ERR_CONNECT_TIMEOUT', 'Connection timed out. Check the service and network.'],
  ['ENOENT', 'File or directory missing. Check the path relative to the app folder.'],
  ['EACCES', 'Permission denied. Check access to the file or service.'],
  ['ERR_INVALID_URL', 'Invalid URL. Check the URL and its base.'],
  ['ERR_MODULE_NOT_FOUND', 'Module not found. Check the import path and installed dependencies.']
])

// Decode only maps emitted by this build. A frame never triggers a file read.
function mapFrame(root, base, outputs, inputs) {
  const files = new Set(Object.keys(inputs))
  const maps = new Map()
  return (path, row, column) => {
    const bytes = outputs.get(path + '.map')
    if (!bytes) return
    if (!maps.has(path)) maps.set(path, new SourceMap(JSON.parse(Buffer.from(bytes).toString())))
    const entry = maps.get(path).findEntry(row - 1, column - 1)
    if (!entry?.originalSource || entry.generatedLine !== row - 1 ||
        !Number.isInteger(entry.originalLine) || entry.originalLine < 0 ||
        !Number.isInteger(entry.originalColumn) || entry.originalColumn < 0) return
    const file = relative(root, fileURLToPath(new URL(entry.originalSource, base)))
    if (!files.has(file) || file.startsWith('..') || file.includes('node_modules') ||
        /[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(file)) return
    return { file, line: entry.originalLine + 1, column: entry.originalColumn + 1 }
  }
}

// Only report project code from a known client chunk. Private server helpers
// and the framework bootstrap do not participate in browser lookups.
export function browserLocation(root, dir, outputs, inputs, browser) {
  const base = pathToFileURL(join(dir, 'client') + sep).href
  const locate = mapFrame(root, base, outputs, inputs)
  const lengths = new Map()
  return frame => {
    const match = /^([\w-]{1,128}\.js):([1-9]\d{0,7}):([1-9]\d{0,7})$/.exec(frame)
    if (!match) return
    const [, script, row, column] = match
    const path = join('client', script)
    if (!outputs.has(path + '.map') || !browser.has(path)) return
    try {
      // findEntry returns the previous segment even past the end of a line.
      if (!lengths.has(path)) {
        const code = Buffer.from(browser.get(path)).toString()
        lengths.set(path, code.split('\n').map(line => line.length))
      }
      if (Number(column) > (lengths.get(path)[row - 1] ?? 0)) return
      const position = locate(path, Number(row), Number(column))
      if (!position || !/^[\w@~.\[\]/-]+\.[cm]?[jt]sx?$/.test(position.file)) return
      if (/(?:^|[./])server(?:[./]|$)|(?:^|\/)(?:\.|route\.ts$)/.test(position.file)) return
      // The excerpt comes from the public JS. Number it with the editor's
      // lines, omitting generated helpers and lines from neighboring modules.
      const lines = {}
      for (let nearby = Number(row) - 2; nearby <= Number(row) + 2; nearby++) {
        const width = lengths.get(path)[nearby - 1]
        if (!width) continue
        const source = nearby === Number(row) ? position : locate(path, nearby, width)
        if (source?.file === position.file) lines[nearby] = source.line
      }
      return { ...position, lines }
    } catch {
      // A dependency's own map may contain virtual or malformed source URLs.
    }
  }
}

export function sourceLocation(root, dir, outputs, inputs) {
  const base = pathToFileURL(join(dir, 'server') + sep).href
  const locate = mapFrame(root, base, outputs, inputs)
  return stack => {
    if (typeof stack !== 'string') return
    for (const line of stack.split('\n', 32)) {
      const at = line.indexOf(base)
      if (at < 0) continue
      const match = /^([\w-]+\.mjs):(\d+):(\d+)\)?$/.exec(line.slice(at + base.length))
      if (!match) continue
      const [, script, row, column] = match
      const position = locate(join('server', script), Number(row), Number(column))
      if (position) return position.file + ':' + position.line + ':' + position.column
    }
  }
}

export const failureDetails = {
  'action()': {
    title: 'Form action failed',
    message: 'action() failed while processing the submission.',
    hint: 'Return nothing, an error object, or a redirect Response from action(). Check the saved state before retrying.'
  },
  'load()': {
    title: 'Loader error',
    message: 'load() failed while preparing page data.',
    hint: 'Check the data source and return a JSON value. Throw a Response for an expected HTTP status.'
  },
  'data validation': {
    title: 'Invalid loader data',
    message: 'The value returned by load() cannot be sent as JSON.',
    hint: 'Return only plain JSON values. Check for Date, undefined, cycles or class instances.'
  },
  import: {
    title: 'Module import failed',
    message: 'The server could not load the page or one of its imports.',
    hint: 'Check the server imports and installed dependencies.'
  },
  render: {
    title: 'Server render failed',
    message: 'A page or layout failed while rendering HTML.',
    hint: 'Check the component and the shape of data.'
  },
  compression: {
    title: 'Response compression failed',
    message: 'The server could not compress the page response.',
    hint: 'Check the response size and available memory.'
  },
  'API handler': { hint: 'Check the method and return a Web Response.' },
  'API response': { hint: 'Check the response stream and handle errors while producing bytes.' }
}

// A browser issue contains framework-owned text and the route file only.
// The terminal can also show a private helper's location or a debug message.
export function devFailure(error, file, phase, locate, debug) {
  const issue = { kind: 'server', ...failureDetails[phase], file }
  try {
    const frame = locate?.(error?.stack)
    const type = [TypeError, ReferenceError, SyntaxError, RangeError, Error].find(C => error instanceof C)
    const code = [error?.code, error?.cause?.code].find(value => advice.has(value))
    const sameFile = frame?.startsWith(file + ':')
    const position = sameFile && /^(\d+):(\d+)$/.exec(frame.slice(file.length + 1))
    if (position) {
      issue.line = Number(position[1])
      issue.column = Number(position[2])
    }
    if (code) {
      issue.code = code
      issue.hint = advice.get(code)
    } else if (type && type !== Error) issue.code = type.name
    const summary = phase + ' failed in ' + (sameFile ? frame : file)
    const where = frame && !sameFile ? '\n  ' + frame : ''
    const reason = code ? code + '  ' + advice.get(code) : type?.name ?? 'Thrown value'
    let detail = ''
    if (debug) {
      const message = typeof error === 'string' ? error : error?.message
      if (typeof message === 'string') {
        const first = stripVTControlCharacters(message.split(/[\r\n\u2028\u2029]/, 1)[0])
        detail = '  ' + first.replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, ' ').slice(0, 300)
      }
    } else if (!code) {
      detail = '  Restart with npm run dev -- --debug to see the message locally.'
    }
    return { terminal: summary + where + '\n  ' + reason + detail, issue }
  } catch {
    // An application getter on the thrown value can fail too.
    return { issue }
  }
}
