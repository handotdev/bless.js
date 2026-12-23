import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// The dev server commits trace files by rename. If a name vanishes between
// listing and stat, retry the entire sample. Never report an incomplete sum.
export function measureFiles(path, { list = readdirSync, stat = statSync } = {}) {
  const names = () => list(path,{recursive:true}).sort()
  for (let retries=0; retries<5; retries++) {
    try {
      const first = names()
      const sizes = first.map(name=>stat(join(path,name))).filter(info=>info.isFile())
      const last = names()
      if (last.length!==first.length || first.some((name,i)=>name!==last[i])) continue
      return { files:sizes.length, bytes:sizes.reduce((sum,file)=>sum+file.size,0), retries }
    } catch(error) {
      if(error.code!=='ENOENT' || retries===4) throw error
    }
  }
  throw new Error('File membership changed during five consecutive disk samples.')
}
