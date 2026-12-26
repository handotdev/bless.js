// A suspended host can advance the VM wall clock while request timers
// remain monotonic. Flag the whole run. Never trim or substitute a round.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function checkClock({ header, blocks, ended }) {
  let previous = Date.parse(header.started)
  let largest = 0
  function visit(time) {
    const gap = Date.parse(time) - previous
    // Stamps are rounded to ms. Allow a small amount of VM clock slew.
    // A 30 s gap exceeds either the 10 s request or 15 s probe timeout.
    assert.ok(Number.isFinite(gap) && gap >= -50 && gap <= 30000,
      'Clock discontinuity before '+time+' ('+Math.round(gap)+' ms). Repeat the full comparison.')
    largest = Math.max(largest,gap)
  }
  for (const b of blocks) {
    visit(b.at)
    previous = Date.parse(b.at) + b.ms
  }
  visit(ended)
  return largest
}

export function checkHost([before,after]) {
  const elapsed = after.wall-before.wall
  const active = after.monotonic-before.monotonic
  assert.ok(elapsed > 0 && active > 0 && Math.abs(elapsed-active) <= 1000,
    'Host wall time disagrees with the monotonic clock. Repeat the full comparison.')
  return elapsed-active
}

export function readHost(file) {
  const readings = readFileSync(file,'utf8').trim().split('\n').map(s=>JSON.parse(s))
  assert.equal(readings.length,2)
  return readings
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  if (process.argv[2] === '--stamp') {
    console.log(JSON.stringify({wall:Date.now(),monotonic:Number(process.hrtime.bigint()/1000000n)}))
  } else {
    const gap = checkClock(JSON.parse(readFileSync(process.argv[2])))
    console.log('Largest gap between measured blocks', Math.round(gap), 'ms')
    if (process.argv[3]) console.log('Host clock difference',checkHost(readHost(process.argv[3])),'ms')
  }
}
