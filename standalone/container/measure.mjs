// Run in a separate read-only observer, joined only to the serving PID namespace.
import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
const file = name=>readFileSync('/proc/1/'+name,'utf8')
const ticks=Number(execFileSync('getconf',['CLK_TCK']))
const stat=file('stat').trim().split(') ').at(-1).split(' ')
const cpuMs=(Number(stat[11])+Number(stat[12]))*1000/ticks
const status=file('status')
const rssMiB=Number(status.match(/VmRSS:\s+(\d+)/)[1])/1024
const fds=readdirSync('/proc/1/fd').length
const threads=Number(status.match(/Threads:\s+(\d+)/)[1])
for(const thread of readdirSync('/proc/1/task')) {
  if(file('task/'+thread+'/children').trim())throw Error('Unexpected serving child process')
}
process.stdout.write(JSON.stringify({rssMiB,cpuMs,fds,threads,ticks}))
