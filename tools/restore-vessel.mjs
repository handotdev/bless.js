// Keep source checkouts on the same Blood listeners as the npm SDK. This
// runs before npm install and in sparse checkouts without standalone/.
import { linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { notices, readListeners } from '../native/listener-inputs.mjs'

const root = resolve(import.meta.dirname,'..')
const files = new Map()
for (const [target,bytes] of readListeners()) {
  for (const dir of ['native/bin','packages/blessjs/bin'])
    files.set(dir+'/bless-'+target,{bytes,mode:0o755})
}
for (const name of notices) {
  files.set('packages/blessjs/bin/notices/'+name,{
    bytes:readFileSync(join(root,'native/notices',name)),mode:0o644
  })
}

// Preflight *both* destinations. A custom build may exist only on the
// workspace CLI path. Never follow a symlink into a different checkout.
const pending = []
for (const [file,{bytes,mode}] of files) {
  const dest = join(root,file)
  let dir = root
  for (const part of dirname(file).split(sep)) {
    dir = join(dir,part)
    const stat = lstatSync(dir,{throwIfNoEntry:false})
    if (stat && !stat.isDirectory()) throw Error('Expected a directory at '+dir)
  }
  const stat = lstatSync(dest,{throwIfNoEntry:false})
  if (!stat) pending.push({dest,bytes,mode})
  else if (!stat.isFile() || (mode === 0o755 && !(stat.mode & 0o100)) ||
           stat.size !== bytes.length || !readFileSync(dest).equals(bytes))
    throw Error('Preserving '+file+'. Move it aside to restore the packaged listener or use npm run native for a local build.')
}
for (const {dest,bytes,mode} of pending) {
  const dir = dirname(dest)
  mkdirSync(dir,{recursive:true})
  const scratch = mkdtempSync(join(dir,'.restore-'))
  try {
    const input = join(scratch,'input')
    writeFileSync(input,bytes,{mode,flag:'wx'})
    linkSync(input,dest) // Atomic install without replacing an existing path.
  } finally { rmSync(scratch,{recursive:true,force:true}) }
}
console.log('Verified Vessel listeners for darwin-arm64, linux-arm64 and linux-x64')
