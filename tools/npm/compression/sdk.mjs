import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import zopfli from '@gfx/zopfli'

// Preserve the tar produced by npm, including file modes, licenses and native bytes.
export async function recompress(archive) {
  const tar = gunzipSync(archive)
  const gzip = await zopfli.gzipAsync(tar, { numiterations:3 })
  assert(tar.equals(gunzipSync(gzip)), 'Package contents changed during compression')
  return gzip
}
