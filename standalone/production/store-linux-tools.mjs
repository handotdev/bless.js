// Only the local tool paths and environment differ from the Mac driver.
// The isolated guest uses the same public lockfiles, command lines and CI flags.
import {dirname,join} from 'node:path'
import {environment as environmentFor} from '../frameworks/setup.mjs'
export {digest,encode,json,lock,meta,validate} from '../frameworks/setup.mjs'

export const area='/tmp/frameworks'
const sdk=dirname(dirname(process.execPath))
export const node=process.execPath
export const pkg=join(sdk,'lib/node_modules/npm/bin/npm-cli.js')
export const depRoot=id=>join(area,'deps',id)
export const environment=home=>({...environmentFor(home,sdk),LANG:'C.UTF-8',
  LD_LIBRARY_PATH:join(sdk,'lib'),npm_config_cache:join(area,'npm'),
  npm_config_globalconfig:join(area,'empty-npmrc'),npm_config_offline:'true',
  npm_config_audit:'false',npm_config_fund:'false'})
