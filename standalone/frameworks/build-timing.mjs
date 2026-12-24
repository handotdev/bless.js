// Show the complete command and the narrower interval reported by Vessel.
// The compiler comparison separately changes the linker in an installed SDK.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync} from 'node:fs'
import {digest,json,text,evidence as sdk} from '../vessel/shared.mjs'
import {audit as build} from './build-clock.mjs'
import {audit as linker} from '../vessel/link-study.mjs'
import {evidence} from './collect.mjs'
import {spread} from '../../bench/report.mjs'

const phases={clean:'Clean',repeat:'Unchanged',edit:'After an edit',restore:'Edit reverted'}
const fmt=(x,d=0)=>x.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
const value=r=>fmt(r.median)
const band=r=>value(r)+' ('+fmt(r.min)+'–'+fmt(r.max)+')'
const median=a=>spread(a).median
const table=(cols,lines)=>[cols,cols.map(()=>'---'),...lines].map(row=>{
  assert.equal(row.length,cols.length)
  return '| '+row.join(' | ')+' |'
}).join('\n')
function compare(blocks,t){
  return t.phases.map(phase=>{
    const subset=blocks.filter(v=>v.phase===phase)
    const pair=Array.from({length:t.rounds},(_,i)=>{
      const group=subset.filter(v=>v.i===i)
      const a=group.find(v=>v.id==='npm'),b=group.find(v=>v.id==='direct')
      assert(a&&b&&a.view===b.view&&a.sha256===b.sha256)
      return {npm:group[0]===a,gain:a.ms-b.ms}
    })
    const wins=pair.filter(v=>v.gain>0).length
    const full=median(pair.map(v=>v.gain))
    const column=first=>pair.some(v=>v.npm===first)?fmt(median(pair.filter(v=>v.npm===first).map(v=>v.gain))):'—'
    const drop=t.rounds>1?pair.map((_,i)=>median(pair.filter((_,j)=>j!==i).map(v=>v.gain))):[full]
    return [phases[phase],fmt(full),wins+'/'+t.rounds,column(true),column(false),fmt(Math.min(...drop))+' to '+fmt(Math.max(...drop))]
  })
}
function graph(blocks,t){
  const top=Math.ceil(Math.max(...blocks.map(v=>v.ms))/500)*500
  const output=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 700" width="1120" height="700" role="img" aria-labelledby="title desc">
<title id="title">Vessel build times on macOS</title>
<desc id="desc">Each panel covers one build step. Each pair shows one round, npm on the left and the CLI called directly on the right. Solid color is the time Vessel reports. The pale cap covers all other elapsed time in that command.</desc>
<rect width="1120" height="700" rx="16" fill="#fbf9f7"/>
<g font-family="system-ui, sans-serif" font-size="13" fill="#251f1c">
<text x="28" y="41" font-size="22" font-weight="660">Where build time goes</text>
<text x="28" y="69" font-size="15" fill="#605654">100 pages  /  milliseconds per command</text>
<rect x="541" y="29" width="16" height="16" rx="3" fill="#900122"/><text x="565" y="42">npm (left)</text>
<rect x="680" y="29" width="16" height="16" rx="3" fill="#116663"/><text x="704" y="42">Direct (right)</text>
<rect x="825" y="29" width="16" height="16" rx="3" fill="#c8bfba"/><text x="849" y="42">Outside reported build time</text>
<text x="541" y="69" fill="#605654">The full bar is wall time. Each pair is one round in chronological order.</text>`]
  const width=459,height=173
  for(const [index,id] of t.phases.entries()){
    const x=83+index%2*543,y=143+Math.floor(index/2)*286
    const dx=width/t.rounds
    output.push(`<text x="${x-49}" y="${y-24}" font-size="17" font-weight="610">${phases[id]}</text>
<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="white"/>`)
    for(const q of [0,.5,1]){
      const v=y+height*(1-q)
      output.push(`<path d="M${x} ${v}h${width}" stroke="#e4dcd6"/><text x="${x-10}" y="${v+4}" text-anchor="end" fill="#605654">${fmt(q*top)}</text>`)
    }
    for(let i=0;i<t.rounds;i++){
      const center=x+dx*(i+.5)
      output.push(`<text x="${center}" y="${y+height+21}" text-anchor="middle" fill="#605654">${i+1}</text>`)
      for(const [j,cmd] of ['npm','direct'].entries()){
        const part=blocks.find(v=>v.id===cmd&&v.i===i&&v.phase===id)
        const a=center+dx*(j ? .03 : -.36)
        for(const [duration,color] of [[part.ms,'#c8bfba'],[part.inside,j?'#116663':'#900122']]){
          const h=duration/top*height
          output.push(`<rect x="${a}" y="${y+height-h}" width="${dx*.33}" height="${h}" fill="${color}"><title>Round ${i+1} · ${cmd} · ${fmt(duration)} ms ${color==='#c8bfba'?'total':'reported'}</title></rect>`)
        }
      }
    }
  }
  output.push('</g></svg>')
  return output.join('\n')+'\n'
}
function render(tag,other,pilot){
  const bDir=evidence(tag),lDir=join(sdk,'compiler',other)
  const b=build(tag),l=linker(other)
  assert.deepEqual(b,json(join(bDir,'summary.json')))
  assert.deepEqual(l,json(join(lDir,'summary.json')))
  const raw=json(join(bDir,'run.json'))
  const {blocks,test:t}=raw
  assert.equal(t.mode,pilot?'test':'study')
  if(!pilot){
    assert.equal(l.pack,'local')
    assert.deepEqual(l.test.pages,[100,1000])
    for(const r of l.rows.filter(r=>r.pages===100))assert.equal(r.sha256,b.executable)
  }
  const paired=compare(blocks,t)
  for(const [i,r] of b.rows.entries())assert.equal(paired[i][1],value(r.pairedMsSaved))
  const picture=graph(blocks,t)
  const original=table(['Step','Wall ms','Reported ms','Outside ms'],b.rows.map(r=>
    [phases[r.phase],...['wall','inside','extra'].map(k=>band(r.original[k]))]))
  const measured=table(['Step','Command','Wall ms','Reported ms','Outside ms','Residual to print','After print'],
    b.rows.flatMap(r=>['npm','direct'].map(cmd=>{
      const v=r[cmd]
      return [phases[r.phase],cmd,band(v.wall),value(v.inside),band(v.extra),value(v.pre),fmt(v.post.median,1)]
    })))
  const timing=table(['Step','Saved ms','Direct faster','npm first','Direct first','Omit one'],paired)
  const control=table(['Pages','Scope','Earlier ms','Release ms','Speedup','Release faster'],l.rows.map(x=>[
    fmt(x.pages),x.kind==='link'?'Link only':'Complete rebuild',band(x.original),band(x.planned),fmt(x.speed.median,2)+'×',x.wins+'/'+x.count]))
  const files='[Build timings](../evidence/bench/'+tag+'/summary.json) · [Command logs](../evidence/bench/'+tag+'/commands/) · [Linker timings](../evidence/vessel/compiler/'+other+'/summary.json)'
  const textOut=`# What the build clock includes

[Framework comparison](results.html#build-production/clean/next) · [Optimizations](EXPERIMENTS.md) · ${files}

The [original study](../evidence/bench/${b.original.group}/summary.json) measured a build from outside the command. Vessel prints the time from entering its standalone build function through assembling the executable. It starts that clock after loading the CLI and stops it before saving the report and publishing the output. This is why timing the whole command can give a different answer.

These are the ${b.original.samples} Vessel builds from the comparison, in milliseconds. Columns show medians with the full range. Outside is computed separately for each build. Do not sum the columns of medians.

${original}

## Changing only the invocation

The follow-up covered ${blocks.length} additional builds. The two commands alternate which runs first in each round. Both use the installed SDK and the same Node version. Every executable, including the edit, had to match the hash from the original study for its exact phase. Dependencies were already installed.

- **npm** runs ${code(t.programs.npm.join(' '))}.
- **direct** runs ${code(t.programs.direct.join(' '))} from the project root. This bypasses npm’s lifecycle hooks. The fixture has none. The ordinary build command remains the supported interface.

![Build time per round for npm and direct invocation](build-timing.svg)

${measured}

Residual to print is the time to the CLI summary minus the reported build time. It includes process startup, module loading, any edit, publishing the output and delivering stdout. After print covers the remaining time until the command closes. These clocks cannot identify which specific operation caused an outlier.

${timing}

Saved milliseconds are the median paired difference, npm minus direct. Positive values favor direct invocation. The next two time columns split the pairs by invocation order. The last column omits one round at a time and gives the lowest and highest resulting medians. These additional runs keep the original release rankings intact.

## Changing only server module resolution

The [linker study](../vessel/link-study.mjs) switches between the earlier resolver and the [release planner](../vessel/resolver.mjs) in separate fixture installations at each project size. It times the warmed linker and then the full repeat build, checking the server bundle, inputs, notices and executable for equality. Each full build includes type checking. The ratio is the median of same-round earlier time divided by release time. The compiler can overlap some steps, so a linker speedup need not produce the same gain on the whole command.

${control}

## Verify

`+codeBlock([
  'node standalone/frameworks/build-clock.mjs '+tag+' --check',
  'node standalone/vessel/link-study.mjs '+other+' --check',
  'node standalone/frameworks/build-timing.mjs --check'
])+'\n\nFor a fresh comparison, follow the [local setup](README.md#run-a-new-comparison). Preserve the original production build logs in the benchmark work directory. Use new labels for each new run.\n\n'+codeBlock([
  'node standalone/frameworks/build-clock.mjs clock-repeat study vessel-builds-01',
  'node standalone/vessel/link-study.mjs linker-repeat local large'
])+'\n'
  return {'BUILD-TIMES.md':textOut,'build-timing.svg':picture}
}
const code=s=>'`'+s+'`'
const codeBlock=rows=>['```sh',...rows,'```'].join('\n')
const mode=process.argv[2]
assert([undefined,'--pilot','--check'].includes(mode))
const pilot=mode==='--pilot'
const artifacts=pilot?render('build-clock-test-01','link-check-01',true):render('build-clock-01','link-large-01',false)
for(const [f,body] of Object.entries(artifacts)){
  if(pilot){console.log(f,body.length);continue}
  const path=join(import.meta.dirname,f)
  if(!mode)writeFileSync(path,body)
  assert.equal(text(path),body)
  console.log(f,digest(path))
}
