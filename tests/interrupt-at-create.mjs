// Preload only in the test child. Deliver a real signal at the instant its
// private directory becomes visible, without relying on the parent's timer.
import fs from 'node:fs'
import { join } from 'node:path'
import { syncBuiltinESMExports } from 'node:module'

const make = fs.mkdtempSync
const prefix = join(process.cwd(),'.bless','run-')
fs.mkdtempSync = function (path,...options) {
  const dir = make(path,...options)
  if (path === prefix) {
    fs.writeSync(2,'Interrupt at run directory creation\n')
    process.kill(process.pid,process.env.BLESS_TEST_INTERRUPT==='SIGINT'?'SIGINT':'SIGTERM')
  }
  return dir
}
syncBuiltinESMExports()
