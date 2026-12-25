// Installed as src/standalone/executable.mjs. Patch a private clone of the
// host, leaving the vendor template and the last successful build untouched.
import {closeSync,openSync,readSync,writeSync,constants,lstatSync,fstatSync,copyFileSync,chmodSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {crc32} from 'node:zlib'

// Format 1 is shared with early executables. A name change is not a new ABI.
const marker=Buffer.from('BLESS-SINGLE-EXECUTABLE!')
const block=256*1024
const width=marker.length+28
const maxHost=128*1024*1024
const maxData=1024**3
const load=(fd,offset,n)=>{
  const b=Buffer.allocUnsafe(n)
  for(let i=0;i<n;){
    const got=readSync(fd,b,i,n-i,offset+i)
    if(!got)throw Error('Truncated executable at offset '+(offset+i))
    i+=got
  }
  return b
}
function store(fd,at,data){
  for(let i=0;i<data.length;){
    const n=writeSync(fd,data,i,data.length-i,at+i)
    if(!n)throw Error('Incomplete executable write')
    i+=n
  }
}

function windows(fd,at,n,apply){
  const buf=Buffer.allocUnsafe(Math.min(n,block))
  for(let pos=0;pos<n;){
    const k=readSync(fd,buf,0,Math.min(n-pos,block),at+pos)
    if(!k)throw Error('Truncated executable')
    apply(buf.subarray(0,k),pos)
    pos+=k
  }
}
function checksum(fd,length){
  const h=createHash('sha256')
  windows(fd,0,length,bytes=>h.update(bytes))
  return h.digest('hex')
}
function locate(fd,size,hint){
  if(Number.isSafeInteger(hint)&&hint>0&&hint+width<=size&&load(fd,hint,marker.length).equals(marker))return hint
  // Old templates and cross-target replacements may use a different offset.
  // Overlap by the marker length so a chunk boundary can never hide a match.
  const end=Math.min(size,maxHost)
  for(let base=0;base+width<=end;base+=block){
    const bytes=load(fd,base,Math.min(end-base,block+marker.length-1))
    const pos=bytes.indexOf(marker)
    if(pos>=0&&base+pos+width<=end)return base+pos
  }
  return -1
}
function hasPayload(fd,hint){
  const size=fstatSync(fd).size
  if(size<width+64||size>maxHost+maxData+(64<<20))return false
  const signature=load(fd,0,4).readUInt32LE(0)
  if(signature!==0xfeedfacf&&signature!==0x464c457f)return false
  const at=locate(fd,size,hint)
  if(at<=0)return false
  const slot=load(fd,at+marker.length,28)
  const count=slot.readUInt32LE(4),start=Number(slot.readBigUInt64LE(8)),length=Number(slot.readBigUInt64LE(16))
  if(slot.readUInt32LE(0)!==1||count<4||count>131072||start<at+width||start>maxHost||
    length<5*count||length>maxData||start+length>size)return false
  let sum=0
  windows(fd,start,length,chunk=>{sum=crc32(chunk,sum)})
  return slot.readUInt32LE(24)===sum
}
export function checkDestination(dest,hint){
  const stat=lstatSync(dest,{throwIfNoEntry:false})
  if(!stat)return
  if(stat.isFile()){
    const fd=openSync(dest,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    try{if(hasPayload(fd,hint))return}
    finally{closeSync(fd)}
  }
  throw Error('Refusing to replace an unrelated file, incomplete executable, directory or link at '+dest+'. Move it before building.')
}

function extendLinkEdit(fd,bytes){
  const intro=load(fd,0,32)
  if(intro.readUInt32LE()!==0xfeedfacf)throw Error('Unsupported macOS host format.')
  const size=intro.readUInt32LE(20)
  if(!size||size>1<<20)throw Error('Invalid Mach-O load command size.')
  const commands=load(fd,32,size)
  for(let at=0;at+8<=size;){
    const n=commands.readUInt32LE(at+4)
    if(n<8||n>size-at)throw Error('Invalid Mach-O command.')
    if(n>=72&&commands.readUInt32LE(at)===25&&commands.toString('ascii',at+8,at+18)==='__LINKEDIT'){
      const length=bytes-Number(commands.readBigUInt64LE(at+40))
      if(length<0)throw Error('Invalid __LINKEDIT offset.')
      commands.writeBigUInt64LE(BigInt(length),at+48)
      commands.writeBigUInt64LE(BigInt(Math.ceil(length/16384)*16384),at+32)
      store(fd,32+at+32,commands.subarray(at+32,at+56))
      return
    }
    at+=n
  }
  throw Error('Missing __LINKEDIT segment in macOS host.')
}

// On macOS the clone flag can fall back to a slow file-and-metadata copy.
// Copy just the pinned bytes in bounded blocks. The checksum below still
// reads the completed private copy before codesign or any patching.
function copyHost(template,tmp) {
  if (process.platform !== 'darwin')
    return copyFileSync(template,tmp,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE)
  const src = openSync(template,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  try {
    const file = fstatSync(src)
    if (!file.isFile() || !file.size || file.size > maxHost) throw Error('Invalid standalone runtime.')
    const out = openSync(tmp,'wx',0o600)
    try { windows(src,0,file.size,(bytes,at)=>store(out,at,bytes)) }
    finally { closeSync(out) }
  } finally { closeSync(src) }
}

// Carry the identity of the private copy across the build. A worker may
// prepare it before linking completes, but another file must never be used.
function identity(stat){
  return [stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':')
}

export function prepareHost(template,tmp,mac,descriptor){
  copyHost(template,tmp)
  chmodSync(tmp,0o755)
  const fd=openSync(tmp,constants.O_RDONLY|constants.O_NOFOLLOW)
  try{
    if(checksum(fd,fstatSync(fd).size)!==descriptor.sha256)
      throw Error('The native host checksum does not match its build metadata. Remove the damaged runtime cache entry and run vessel runtime again.')
  }finally{closeSync(fd)}
  if(mac)execFileSync('/usr/bin/codesign',['--remove-signature',tmp],{stdio:'pipe'})
  return identity(lstatSync(tmp,{bigint:true}))
}

export function assemble(tmp,{data,count},mac,descriptor,expected){
  const sign=(...args)=>execFileSync('/usr/bin/codesign',[...args,tmp],{stdio:'pipe'})
  let fd=openSync(tmp,constants.O_RDWR|constants.O_NOFOLLOW|constants.O_NONBLOCK)
  let hostBytes
  const payload=crc32(data)
  try{
    const stat=fstatSync(fd,{bigint:true})
    if(!stat.isFile()||identity(stat)!==expected)throw Error('The prepared runtime changed during the build.')
    hostBytes=Number(stat.size)
    const at=locate(fd,hostBytes,descriptor.locator)
    if(at<0||hostBytes>maxHost)throw Error('Incompatible Vessel native host. Reinstall the standalone distribution.')
    const slot=Buffer.alloc(28)
    slot.writeUInt32LE(1)
    slot.writeUInt32LE(count,4)
    slot.writeBigUInt64LE(BigInt(hostBytes),8)
    slot.writeBigUInt64LE(BigInt(data.length),16)
    slot.writeUInt32LE(payload,24)
    store(fd,at+marker.length,slot)
    if(mac)extendLinkEdit(fd,hostBytes+data.length)
    store(fd,hostBytes,data)
  }finally{closeSync(fd)}
  if(mac){
    sign('-s','-','--timestamp=none','--identifier','org.vessel.app')
    sign('--verify','--strict')
  }
  fd=openSync(tmp,constants.O_RDONLY|constants.O_NOFOLLOW)
  try{
    windows(fd,hostBytes,data.length,(bytes,at)=>{
      if(!data.subarray(at,at+bytes.length).equals(bytes))throw Error('Packaging changed the embedded data.')
    })
    const size=fstatSync(fd).size
    return {bytes:size,hostBytes,sha256:checksum(fd,size),payload}
  }finally{closeSync(fd)}
}
