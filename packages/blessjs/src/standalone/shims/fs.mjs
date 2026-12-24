import { native } from '../web-base.mjs'

export function mkdirSync(path, options = {}) {
  if (typeof path !== 'string' || !path || path.includes('\0')) throw new TypeError('Expected a local path.')
  if (options.recursive !== true) throw new TypeError('Standalone mkdirSync requires { recursive:true }.')
  const mode = options.mode ?? 0o777
  if (!Number.isInteger(mode) || mode < 0 || mode > 0o777) throw new RangeError('Invalid directory mode.')
  try { native.mkdir(path, mode) }
  catch (error) {
    native.log('Bless · Cannot create directory. Check the configured data directory and write permissions.')
    throw error
  }
}
