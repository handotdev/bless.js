// Only files explicitly included by the standalone compiler are available.
// There is deliberately no fallback to the host filesystem.
export async function readFile(path, encoding) {
  if (typeof path !== 'string' || !/^utf-?8$/i.test(encoding))
    throw new TypeError('Standalone readFile supports literal UTF-8 text paths only.')
  const files = globalThis.__blessFiles
  if (!files || !Object.hasOwn(files, path)) throw new Error('This file was not packaged by Bless.')
  return files[path]
}
