import { strict as assert } from 'node:assert'
import { Buffer } from 'node:buffer'
import { EventEmitter, once } from 'node:events'
import { basename, extname, join, resolve } from 'node:path/posix'
import { nextTick } from 'node:process'
import { StringDecoder } from 'node:string_decoder'
import { promisify } from 'node:util'
import { parse, serialize } from 'cookie'
import { lookup } from 'mime-types'
import { match } from 'path-to-regexp'
import { nanoid } from 'nanoid'
import { v4, validate } from 'uuid'
import { Buffer as SafeBuffer } from 'safe-buffer'
import cookies from 'set-cookie-parser'
import bytes from 'bytes'
import picomatch from 'picomatch'
import dayjs from 'dayjs'
import slugify from 'slugify'
import { z } from 'zod'
import * as v from 'valibot'

const shape = z.object({ name:z.string().min(1), track:z.string(), size:z.string() })
const asset = picomatch('music/*.mp3')
const route = match('/album/:slug')
const read = promisify((done:(err:null, label:string)=>void) => nextTick(done, null, 'Blue Hour'))

export async function catalog() {
  const emitter = new EventEmitter()
  const waiting = once(emitter, 'album')
  const title = await read()
  emitter.emit('album', title)
  const [name] = await waiting
  const item = shape.parse({ name, track:'01.mp3', size:'1.5KB' })
  const slug = slugify(item.name, {lower:true})
  const path = join('music', item.track)
  const parsed = route('/album/' + slug)
  const input = Buffer.from('Vessel · 雪 🎧')
  const decoder = new StringDecoder('utf8')
  const decoded = decoder.write(input.subarray(0, 11)) + decoder.end(input.subarray(11))
  assert.equal(decoded, input.toString())
  assert.equal(resolve('.'), process.cwd())
  assert.equal(SafeBuffer.from(decoded).toString('hex'), input.toString('hex'))
  assert.equal(extname(path), '.mp3')
  assert(asset(path))
  assert(parsed && parsed.params.slug === slug)
  const header = serialize('selection', 'Été', {httpOnly:true,sameSite:'lax',path:'/'})
  const cookie = cookies.parseString(header)
  assert.equal(parse(header).selection, cookie.value)
  assert.equal(cookie.httpOnly,true)
  assert.equal(cookie.sameSite,'Lax')
  const id = nanoid()
  assert(v.safeParse(v.pipe(v.string(),v.length(21)), id).success)
  assert(validate(v4()))
  assert.equal(typeof process.hrtime.bigint(), 'bigint')
  return {
    name:item.name, slug, format:lookup(basename(path)), bytes:bytes.parse(item.size),
    date:dayjs('2025-06-01').format('YYYY-MM-DD'), cookie:cookie.value, decoded, id
  }
}
