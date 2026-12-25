import { mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

// Match a fenced example to its file, so moving a section cannot swap two snippets.
export function listing(markdown, file, language = file.split('.').at(-1)) {
  const matches = [...markdown.matchAll(/^([^\n]+)\n\n```(\w+)\n([\s\S]*?)\n```$/gm)]
    .filter(([, intro, lang]) => lang === language && intro.includes('`' + file + '`'))
  if (matches.length !== 1) throw Error('Expected one ' + language + ' example for ' + file)
  return matches[0][3]
}

// The offline rehearsals use the archived SDK. Resolve the published import
// inside the temporary test app so the listings run verbatim.
export function linkArchivedSdk(app, sdk = join(app, 'node_modules/blessjs')) {
  mkdirSync(join(app, 'node_modules'), { recursive: true })
  symlinkSync(sdk, join(app, 'node_modules/vessel-react'), 'dir')
}
