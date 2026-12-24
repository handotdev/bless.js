import { Hono } from 'hono'
import { catalog } from '../../../lib/catalog.server'

const api = new Hono()
api.get('/api/catalog', async c => c.json(await catalog()))
api.onError(() => { throw Error('PORTABLE_SERVER_ONLY_9B71') })
export function GET(request: Request) {
  return api.fetch(request)
}
