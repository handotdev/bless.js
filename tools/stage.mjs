import { copyFileSync, chmodSync, existsSync, cpSync, renameSync } from 'node:fs'
import { join } from 'node:path'

const running = process.platform + '-' + process.arch
for (const target of new Set([running,'darwin-arm64','linux-arm64','linux-x64'])) {
  const name = 'bless-' + target
  const binary = join('native', 'bin', name)
  if (!existsSync(binary)) {
    if (target === running) throw Error('Build the pinned listener with native/build.sh first.')
    continue
  }
  const file = join('packages/blessjs/bin', name)
  copyFileSync(binary, file + '.next')
  chmodSync(file + '.next', 0o755)
  renameSync(file + '.next', file)
  console.log('Staged ' + file)
}
cpSync('native/notices','packages/blessjs/bin/notices',{recursive:true})
