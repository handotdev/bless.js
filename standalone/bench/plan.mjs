// Trial definitions and interpretation criteria shared by the runner and report.
const internal='--engines=node,blood,standalone'
const next=internal+',next'
export const jobs={
  primary:['run',internal,'--rounds=10','--warmup=384','--samples=10000','--pages=100'],
  tuned:['run',next,'--workers=8','--rounds=10','--warmup=384','--samples=10000','--pages=100'],
  control:['run',next,'--only=browser,http','--rounds=5','--warmup=384','--samples=10000','--pages=100'],
  shop:['shop','--rounds=10','--samples=10240'],
  probes:['run',internal,'--only=http','--workloads=pair-file,pair-api,pair-react','--rounds=10','--warmup=384','--samples=10000'],
  delay:['run',next,'--only=http','--workloads=delay','--delay-ms=10','--rounds=5','--samples=512','--warmup=64'],
  scale:['run',internal,'--pages=1000','--workloads=ssr,json','--rounds=6','--warmup=384','--samples=10000'],
  largeControl:['run',next,'--pages=1000','--workers=8','--workloads=ssr,json','--rounds=5','--warmup=384','--samples=10000'],
  refresh:['refresh','collect','12','10'],
  profile:['profile'],
  quick:['run',internal,'--quick','--workloads=ssr,json','--probes'],
  delayCheck:['run',next,'--quick','--workloads=delay']
}

export const releaseJobs=Object.keys(jobs).filter(name=>!['quick','delayCheck'].includes(name))
export function trialArgs(label,job) {
  const [script,...params]=jobs[job]
  return ['standalone/bench/'+script+'.mjs',['refresh','profile'].includes(script)?label:'--label='+label,...params]
}
// Define “comparable tail” before collection. Require a sustained margin
// across rounds, not just one high-throughput test or a short probe.
export const thresholds={ssr:1,memory:.7,click:.5,dynamic:2,tail:1.1,fraction:.8,edit:1.1}
export const representative=['ssr','json','hit','miss','shop']
