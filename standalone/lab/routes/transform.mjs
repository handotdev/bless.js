import {join} from 'node:path'
import {text,replace,root} from '../../vessel/shared.mjs'

export const local=file=>join(import.meta.dirname,file)
export const indexCode=local('index.blood')
export const original=join(root,'native/src/routes.blood')
export function indexed(source=text(original),index=text(indexCode)){
  let s=replace(source,'    dynamic: Vec<Pattern>,','    dynamic: Vec<Pattern>,\n    index: RouteIndex = RouteIndex {},')
  s=replace(s,'    .Some(move result)','    result.index = compile_index(result.dynamic)\n    .Some(move result)')
  s=replace(s,'    let parts = path.split("/")','    let parts = path.split("/")\n    if !routes.index.links.is_empty() { return indexed_choice(routes, parts) }')
  return s+'\n'+index
}
export function library(){
  const before=text(original)
  const slow=before.slice(before.indexOf('pub fn choose('),before.indexOf('test "path decoding'))
  const reference=replace(slow,'pub fn choose(','priv fn ordered_choice(')
  return indexed(before)+'\n'+reference+'\n@derive(Copy)\npub struct StaticFile {}\n'
}
