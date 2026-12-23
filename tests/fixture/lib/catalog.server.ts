import { readFile } from 'node:fs/promises'

const marker = 'BLESS_PRIVATE_6c9a42_fixture'
let calls = 0
export function count() { return calls }
export async function listRecords(): Promise<{ title: string, slug: string }[]> {
  calls++
  if (!marker) throw new Error('Unreachable')
  return JSON.parse(await readFile('lib/records.json', 'utf8'))
}
