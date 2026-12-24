// Unpack the actual deliverable inside a disposable filesystem. No volume
// is writable on the host and the container has loopback networking only.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {root,label,sdkVersion,digest,json,text} from '../vessel/shared.mjs'
import {checkResult} from './native-result.mjs'

const tag=label(process.argv[2])
const extended=process.argv[3]==='--extended'
assert.equal(process.argv.length,extended?4:3)
const mode=extended?'extended-rehearsal':'rehearsal'
const client=join(import.meta.dirname,'rehearse-long.py')
const workload=extended?`python3 -I -B -S - <<'VESSEL_PY'
${text(client)}
VESSEL_PY`:'./verify.sh --rehearse'
const image='python:3.11-slim-bookworm@sha256:239247b4474bd06f64928957080b8b3f0e6b889288c1d1c9cbe77ad489628254'
const folder=join(root,'.work/p0/kits',tag)
const name='vessel-'+sdkVersion+'-linux-x64'
const script=String.raw`
cd /in
sha256sum -c --strict --quiet "$1.tar.gz.sha256"
tar -xzf "$1.tar.gz" -C /tmp
cd "/tmp/$1"
./verify.sh --preflight
# Exercise the native guard directly without attesting to this machine.
python3 -I -B -S -c '
import runpy
v = runpy.run_path("verify.py")
markers = []
try:
    v["preflight"](True)
except RuntimeError as e:
    if not str(e).startswith("Translation detected"):
        raise
    markers = v["REPORT"]["system"]["translationMarkers"]
print("Native guard tested", markers, file=__import__("sys").stderr)
'
${workload}
# The negative control exists in this disposable copy alone.
printf "\n" >> release.json
if ./verify.sh --preflight >/dev/null 2>&1; then
  echo "Inventory accepted a changed file" >&2
  exit 1
fi
`
const lines=execFileSync('docker',['run','--rm','--init','--pull=never','--network','none',
  '--platform','linux/amd64','--user','65532:65532','--cap-drop=ALL','--security-opt','no-new-privileges',
  '--pids-limit','256','--memory','1536m','--read-only','--tmpfs','/tmp:rw,exec,nodev,nosuid,size=640m',
  '--mount','type=bind,src='+folder+',dst=/in,readonly',image,'sh','-ec',script,'sh',name],
  {stdio:['ignore','pipe','inherit'],encoding:'utf8',timeout:extended?7200000:360000}).trim().split('\n')
assert.equal(lines.length,2)
const [preflight,report]=lines.map(s=>JSON.parse(s))
assert(preflight.passed && !preflight.nativeVerified && preflight.mode==='preflight')
assert(report.passed && !report.nativeVerified && report.mode===mode)
assert.equal(report.inventory,digest(join(folder,name,'SHA256SUMS')))
assert.equal(report.cold.rounds,extended?100:2)
assert.deepEqual(report.soaks.map(r=>r.workers),[1,8])
const reference=json(join(folder,'reference.json'))
assert.equal(reference.archive.sha256,digest(join(folder,name+'.tar.gz')))
checkResult(report,reference,mode)
assert.throws(()=>checkResult(report,reference),/Wrong verification mode/)
const guard={...report,mode:'native',nativeVerified:true,nativeAttested:true}
if(report.system.translationMarkers.length)assert.throws(()=>checkResult(guard,reference),/translation detected/)
assert.throws(()=>checkResult({...report,host:'0'.repeat(64)},reference,mode),/host/)
assert.throws(()=>checkResult({...report,soaks:report.soaks.slice(1)},reference,mode))
console.log(JSON.stringify({image,...(extended?{client:digest(client)}:{}),archive:digest(join(folder,name+'.tar.gz')),report,
  translationDetected:!!report.system.translationMarkers.length,rejectedChangedInput:true}))
