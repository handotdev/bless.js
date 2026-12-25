// Only accept locations in public, same-origin bundles, even if the app
// throws an object with a custom stack. Keep URL parameters out of reports.
export function browserIssue(error, fallback, type) {
  let title, name, stack
  try {
    title = typeof error === 'string' ? error : error?.message
    name = error?.name
    stack = error?.stack
  } catch { /* A thrown object can have getters that throw. */ }
  if (typeof title !== 'string' || !title.trim()) title = fallback || type || 'An error occurred in the browser.'
  const [summary, ...lines] = title.trim().slice(0, 3000)
    .replace(/https?:\/\/[^\s)]+/gi, url => url.split(/[?#]/, 1)[0])
    .split(/\r?\n/)
  const issue = {
    kind: 'client', code: type || (typeof name === 'string' && /^[\w.]{1,64}$/.test(name) ? name : 'Error'),
    title: summary, message: lines.join('\n').trim()
  }
  const frames = []
  if (typeof stack === 'string') {
    for (const line of stack.slice(0, 16000).split('\n', 24)) {
      const at = line.indexOf(location.origin + '/_bless/')
      if (at < 0) continue
      const match = /^\/_bless\/([\w-]{1,128}\.js):([1-9]\d{0,7}):([1-9]\d{0,7})\)?$/.exec(line.slice(at + location.origin.length))
      if (!match) continue
      const [, file, row, col] = match
      const symbol = line.slice(0, at).trimStart().replace(/^at /, '').replace(/[(@ ]+$/, '')
      const fn = /^[\w$. <>[\]]{1,90}$/.test(symbol) ? symbol : ''
      frames.push({ fn, file, location: file + ':' + row + ':' + col })
      if (!issue.file || (issue.file.startsWith('app-') && !file.startsWith('app-')))
        Object.assign(issue, { file, line: Number(row), column: Number(col) })
      if (frames.length === 12) break
    }
  }
  if (frames.length) {
    issue.frames = frames
    issue.stack = frames.map(({ fn, location }) => fn ? fn + '  ' + location : location).join('\n')
  }
  if (type === 'Unhandled rejection') issue.hint = 'Handle the failed promise with a catch handler or a try/catch around await.'
  if (type === 'Hydration') issue.hint = 'Use the same initial data and markup on the server and in the browser.'
  return issue
}

export async function originalLocation({ file, line, column }) {
  try {
    const response = await fetch('/_bless/dev?frame=' + file + ':' + line + ':' + column, { redirect: 'error' })
    if (response.ok) return await response.json()
  } catch { /* Keep the compiled location when the dev server is offline. */ }
}

export async function browserFrame({ file, line }) {
  try {
    const response = await fetch('/_bless/' + file, { redirect: 'error' })
    if (!response.ok || !response.headers.get('content-type')?.includes('javascript') ||
        Number(response.headers.get('content-length')) > 2_000_000) return
    const lines = (await response.text()).split('\n', line + 2)
    if (!lines[line - 1] || lines[line - 1].length > 800) return
    const start = Math.max(0, line - 3)
    return lines.slice(start).map((text, i) => ({ number: start + i + 1, text: text.slice(0, 800) }))
  } catch { /* A save can retire this chunk while the panel opens. */ }
}
