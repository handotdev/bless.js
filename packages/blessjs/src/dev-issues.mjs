// Only project-relative UI routes can appear in the browser. During a rebuild
// also check the previous manifest. Compiler paths can point into dependencies,
// generated files or server modules, even for an error on the current page.
function routeFile(file, known) {
  if (typeof file !== 'string' || file.length > 180 || (known && !known.has(file))) return
  if (!/^app\/(?:[\w~-][\w.~-]*\/|\[(?:\.\.\.)?[A-Za-z_]\w*\]\/)*(?:page|layout|404|error)\.tsx$/.test(file)) return
  if (!/(?:^|[./])server\/|\/node_modules\//.test(file)) return file
}

function issue(code, title, message, hint) {
  return { kind: 'build', code, title, message, hint }
}

function compilerIssue(text = '') {
  if (/^(?:Could not|Cannot) resolve /.test(text))
    return issue('IMPORT_NOT_FOUND', 'Module not found', 'The compiler could not locate an imported module.',
      'Check the import path or install the missing dependency.')
  if (text.startsWith('Server-only dependency') || text.includes(' belongs on the server.'))
    return issue('SERVER_ONLY_IMPORT', 'Server-only import', 'Browser code depends on a module that can only run on the server.',
      'Move server-only code into load(), action() or a route handler. Return only browser-safe data.')
  if (text.startsWith('No matching export'))
    return issue('MISSING_EXPORT', 'Export not found', 'An import requests a name that the module does not export.',
      'Check the spelling and whether the export is named or default.')
  if (text.includes('A browser expression uses a server export.'))
    return issue('SERVER_ONLY_BINDING', 'Server export used in the browser', 'A component is reading a server export directly.',
      'Submit a form with method="post" to run action(). Read the validation result from actionData.')
  if (text.includes('Declare export async function action(context)'))
    return issue('INVALID_SERVER_EXPORT', 'Invalid form action', 'The action export must be a function.',
      'Declare export async function action(context) in your page.')
  if (text.includes('export const stream ='))
    return issue('INVALID_SERVER_EXPORT', 'Invalid streaming option', 'Streaming needs a literal setting on a page.',
      'Declare export const stream = true in this page.')
  if (text.includes('export const multipart =') || text.includes('A multipart form needs an exported action'))
    return issue('INVALID_SERVER_EXPORT', 'Invalid multipart form', 'File uploads require a page action.',
      'Declare export const multipart = true and an action function in this page.')
  if (text.includes('A browser expression uses load, cache, prerender or generateStaticParams.'))
    return issue('SERVER_ONLY_BINDING', 'Server export used in the browser', 'A component is reading a server export directly.',
      'Return the value from load() and read it from the data prop.')
  if (text.includes('export const cache =') || text.includes('A cache policy needs an exported load function.'))
    return issue('INVALID_CACHE', 'Invalid cache policy', 'Caching requires a loader and a fixed lifetime.',
      'Export load() and declare a cache object with an integer seconds value from 1 to 86400.')
  if (text.includes('Declare load and cache directly, outside destructuring.'))
    return issue('INVALID_SERVER_EXPORT', 'Invalid server export', 'Vessel cannot separate a destructured server export from browser code.',
      'Declare load, action and cache as separate exports.')
  if (/^(Expected corresponding JSX|Unterminated JSX|Unexpected closing)/.test(text))
    return issue('SYNTAX_ERROR', 'Unclosed JSX tag', 'The opening and closing tags do not match.',
      'Close nested tags in reverse order or use a self-closing tag.')
  if (/^Unterminated (?:string|template)/i.test(text))
    return issue('SYNTAX_ERROR', 'Unclosed string', 'A string is missing its closing delimiter.',
      'Check for a missing quote or backtick on this line.')
  if (/^(?:Unexpected|Expected|Missing|Unterminated|Invalid)\b/.test(text))
    return issue('SYNTAX_ERROR', 'Unexpected token', 'The parser could not finish reading this expression.',
      'Check this line and the previous line for missing values, commas or closing brackets.')
  return issue('BUILD_FAILED', 'Build failed', 'Vessel could not compile the app.',
    'Check the dev server terminal for the full error.')
}

function buildIssue(text) {
  if (text.startsWith('Ambiguous route ')) {
    const match = /^Ambiguous route \S+ in (\S+) and (\S+)\. Move one to a different literal path\./.exec(text)
    const first = routeFile(match?.[1])
    const second = routeFile(match?.[2])
    return issue('AMBIGUOUS_ROUTE', 'Conflicting routes',
      first && second ? first + ' and ' + second + ' match the same URL.' : 'Two routes match the same URL.',
      'Move one route to a different literal path. Renaming a parameter does not distinguish URLs.')
  }
  if (text.startsWith('Invalid segment '))
    return issue('INVALID_SEGMENT', 'Invalid route segment', 'A folder name in app/ is not a valid URL segment.',
      'Use a literal like records, a parameter like [slug], or a final [...slug].')
  if (text.startsWith('Duplicate parameter '))
    return issue('DUPLICATE_PARAMETER', 'Duplicate route parameter', 'A route uses the same parameter name twice.',
      'Give each parameter in the route a unique name.')
  if (text.startsWith('Catch-all '))
    return issue('CATCH_ALL_POSITION', 'Misplaced catch-all', 'A catch-all parameter consumes all remaining URL segments.',
      'Move the catch-all parameter to the end of the route.')
  if (text.startsWith('No routes found.'))
    return issue('NO_ROUTES', 'No routes found', 'Vessel could not find a page or route handler in app/.',
      'Create app/page.tsx with a default React component.')
  if (text.startsWith('vessel.config.json:'))
    return issue('INVALID_CONFIG', 'Invalid configuration', 'Vessel could not read the routing configuration.',
      'Check vessel.config.json and the validation message in the dev server terminal.')
  const page = /^(\S+) needs a default React component\./.exec(text)
  if (page) {
    const result = issue('MISSING_COMPONENT', 'Missing default export', 'This file needs a default React component.',
      'Export the component with export default.')
    const file = routeFile(page[1])
    if (file) result.file = file
    return result
  }
  return compilerIssue(text)
}

// Before the first build, keep boundary violations and project setup errors
// fatal. Check the entire failure, including errors beyond the overlay limit.
const recoverable = new Set(['SYNTAX_ERROR', 'IMPORT_NOT_FOUND', 'MISSING_EXPORT'])
export function recoverableBuild(error) {
  const errors = error?.cause?.errors
  if (Array.isArray(errors) && errors.length) return errors.every(({ text }) => recoverable.has(compilerIssue(text).code))
  return buildIssue(String(error?.message ?? '')).code === 'MISSING_COMPONENT'
}

// Reconstruct just the shape of a short expression. Reject quotes, comments
// and unfamiliar syntax, and replace every name and number with a placeholder.
// Pad each placeholder to keep the caret aligned with the original column.
const keywords = new Set(['export', 'default', 'function', 'const', 'let', 'var', 'return', 'if', 'else', 'async', 'await'])
function syntaxShape(source) {
  if (!source || source.length > 180 || /[^\w$ \t=(){}\[\],.:;+*?!<>\/-]|\/\/|\/\*|\*\//.test(source)) return
  const text = source.replace(/[\w$]+/g, word => keywords.has(word) ? word : '…'.padEnd(word.length))
  if (/[=(){}\[\],.:;?!<>]/.test(text)) return text.trimEnd()
}

// Never forward compiler messages, imported names, notes, stack traces or
// source lines. Limit the queue so one broken module cannot flood every tab.
export function buildIssues(error, known) {
  const errors = error?.cause?.errors ?? error?.errors
  if (!Array.isArray(errors) || !errors.length) return [buildIssue(String(error?.message ?? ''))]
  return errors.slice(0, 8).map(({ text, location, detail }) => {
    const result = compilerIssue(text)
    // splitPage failures include their original app location. esbuild's own
    // location for these failures is the plugin wrapper in node_modules.
    if (detail?.location && text.startsWith('app/')) {
      location = { file: text.split(':', 1)[0], line: detail.location.line, column: detail.location.column }
    }
    const file = routeFile(location?.file, known)
    if (!file) return result
    result.file = file
    const { line, column } = location
    if (!Number.isSafeInteger(line) || line <= 0 || !Number.isSafeInteger(column) || column < 0) return result
    result.line = line
    result.column = column + 1
    if (result.code !== 'SYNTAX_ERROR') return result
    const shape = syntaxShape(location.lineText)
    if (!shape) return result
    result.frame = [{ number: line, text: shape }]
    if (/^\s*(?:const|let|var)\s+…\s*=\s*;?$/.test(shape)) {
      result.message = 'The variable declaration is missing a value.'
      result.hint = 'Add a value after the equals sign.'
    }
    return result
  })
}

// Older tabs only read the single-line error field in the dev poll.
export function buildHint({ file, line, column, message, hint, code }) {
  if (code === 'AMBIGUOUS_ROUTE') return message + ' ' + hint
  const where = file ? ' in ' + file + (line ? ':' + line + ':' + column : '') : ''
  return 'Build failed' + where + '. ' + hint + ' Save to retry.'
}
