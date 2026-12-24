// Test the actual installed package outside the checkout. Only the driver
// imports Playwright from the development workspace. Test apps inherit the
// dependency tree installed from the packed generator's own lockfile.
import { join, dirname } from 'node:path'
import { spawnSync } from 'node:child_process'
import { mkdtempSync,realpathSync,rmSync,existsSync,mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { root, evidence, digest, json, execute } from '../tests/support.mjs'

const standalone = process.argv.includes('--standalone')
const inventory = json(join(root,standalone?'standalone/artifacts/packages/manifest.json':'artifacts/manifest.json'))
const workspace = realpathSync(mkdtempSync('/tmp/bless-installed-'))
const tree = join(workspace,'Installed workspace')
const env = {
  PATH:[dirname(process.execPath),'/usr/bin','/bin','/usr/sbin','/sbin','/usr/local/bin'].join(':'),
  LANG:'en_US.UTF-8', HOME:join(workspace,'home'),npm_config_cache:join(root,'.work/npm'),npm_config_offline:'true',
  npm_config_userconfig:'/dev/null',npm_config_ignore_scripts:'true',npm_config_update_notifier:'false'
}
try {
  mkdirSync(env.HOME)
  for (let path=workspace;;path=dirname(path)) {
    assert.ok(!existsSync(join(path,'node_modules')))
    if (path===dirname(path)) break
  }
  execute(process.execPath,[join(root,'tools/create.mjs'),...(standalone?['--standalone']:[]),tree,'--offline'],workspace,env)
  const runtime = join(tree,'node_modules/blessjs')
  assert.equal(digest(join(tree,'vendor/blessjs.tgz')),inventory.framework.sha256)
  assert.equal(realpathSync(runtime),runtime)
  assert.equal(realpathSync(join(tree,'node_modules/.bin/bless')),join(runtime,'bin/bless.mjs'))
  for (const path of inventory.framework.files) {
    assert.equal(digest(join(runtime,path)),digest(join(root,'packages/blessjs',path)),path+' differs from the working tree')
  }
  console.log('  ✓ Installed runtime bytes match every packaged file · '+inventory.framework.sha256)
  for (const file of ['tests/lifecycle.mjs','tests/active-routes.mjs','tests/root-inputs.mjs','tests/streaming.mjs','tests/integration.mjs']) {
    const result = spawnSync(process.execPath,[file],{cwd:root,stdio:'inherit',env:{...env,
      BLESS_EVIDENCE_ROOT:evidence,BLESS_TEST_CLI:join(runtime,'bin/bless.mjs'),BLESS_TEST_TREE:tree,BLESS_TEST_SHA:inventory.framework.sha256}})
    if (result.error) throw result.error
    assert.equal(result.status,0,file)
  }
} finally { rmSync(workspace,{recursive:true,force:true}) }
