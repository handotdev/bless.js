// Shared by create-vessel-app and vessel. A pipe is a log, even with FORCE_COLOR.
import { stripVTControlCharacters } from 'node:util'

export function clean(value) {
  return stripVTControlCharacters(String(value)).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '')
}

export const elapsed = ms => ms < 1000 ? Math.round(ms) + ' ms' : (ms / 1000).toFixed(2) + ' s'

export function terminal(stream = process.stdout, env = process.env) {
  const interactive = Boolean(stream.isTTY && !env.CI && env.TERM !== 'dumb')
  const colors = interactive && env.NO_COLOR === undefined && env.FORCE_COLOR !== '0'
  const depth = colors ? stream.getColorDepth?.(env) ?? 4 : 1
  const style = code => text => depth > 1 ? '\x1b[' + code + 'm' + text + '\x1b[0m' : String(text)
  const bold = style(1), muted = style(2)
  const rose = style(depth >= 24 ? '38;2;255;100;121' : depth >= 8 ? '38;5;204' : '91')
  const coral = style(depth >= 24 ? '38;2;220;59;94' : depth >= 8 ? '38;5;168' : '31')
  const width = () => interactive ? stream.columns || 80 : 80
  const write = line => stream.write(line + '\n')

  function header(version, context) {
    const fields = context.map(clean).filter(Boolean)
    const label = fields.join('  ·  ')
    const title = bold('Vessel') + '  ' + muted(clean(version))
    if (!interactive) return write('✦ Vessel ' + clean(version) + ' · ' + label)
    if (width() < 42 || label.length + 13 > width()) {
      const short = fields.join(' · ')
      const contextLine = short.length + 2 <= width() ? short : fields.slice(1).join(' · ') || short
      return write('\n  ' + rose('✦') + ' ' + title + '\n  ' + muted(contextLine) + '\n')
    }
    // Mirror the two strokes around the center seam on the terminal grid.
    write('\n  ' + rose('▜█▖') + '  ' + coral('▗█▛') + '  ' + title)
    write('   ' + rose('▜█▙') + coral('▟█▛') + '   ' + muted(label))
    write('    ' + rose('▝█') + coral('█▘') + '\n')
  }

  function rows(items) {
    const pad = Math.max(...items.map(([key]) => key.length))
    return items.map(([key, value]) => {
      const compact = 4 + pad + stripVTControlCharacters(value).length > width()
      return '  ' + muted(key.padEnd(compact ? 0 : pad)) + (compact ? '\n    ' : '  ') + value
    }).join('\n')
  }

  function group(title, items) {
    const pad = Math.max(...items.map(([key]) => key.length))
    const stacked = items.some(([, desc]) => 6 + pad + desc.length > width())
    write('  ' + bold(title))
    for (const [key, desc] of items) {
      const details = stacked ? '\n      ' + wrap(desc, width() - 6).join('\n      ') : '  ' + desc
      write('    ' + rose(key.padEnd(stacked ? 0 : pad)) + muted(details))
    }
    write('')
  }

  function success(label, time) {
    write('  ' + rose('✓') + ' ' + bold(label) + (time == null ? '' : muted(' in ' + elapsed(time))))
  }

  function error(message, label = 'Error') {
    const lines = String(message).split('\n').map(clean)
    const summary = lines.shift()
    const at = summary.match(/^(.+:\d+:\d+) [-\u2014] (.+)$/)
    if (at) {
      write('  ' + rose('× ' + label) + '  ' + bold(at[2]))
      write('    ' + muted(at[1]))
    } else write('  ' + rose('× ' + label) + '  ' + summary)
    for (const line of lines) write(line ? '    ' + line : '')
  }

  return { interactive, header, rows, group, success, error, bold, muted, rose, width, write }
}

function wrap(text, width) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const current = lines.at(-1)
    if (current && current.length + 1 + word.length > width) lines.push(word)
    else lines[lines.length - 1] += (current ? ' ' : '') + word
  }
  return lines
}

export const out = terminal()
export const err = terminal(process.stderr)
export function updated(ms, recovered) {
  if (!out.interactive) return console.log('  Updated in ' + ms + ' ms')
  if (recovered) return out.success('Rebuilt', ms)
  out.write('  ' + out.rose('↻') + ' Updated ' + out.muted('in ' + elapsed(ms)))
}
