import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {guard} from './sensitive.mjs'
import {checkScope,fingerprint} from './project-contract.mjs'

// Only a host adapter can supply evidence. A temporary directory alone is not isolation.
const required=['fresh','resume','usage','stopTree','denyOutsideRead','denyOutsideWrite','denyNetwork','denyShell','tools']
export function verifiedRuntime(host,person){
 if(!host||!['codex','claude'].includes(person.provider)||!person.accountId)return
 const live=host.identity(person),proof=host.evidence(person)
 if(!live||!proof||typeof host.run!=='function'||live.os!==process.platform||live.release!==os.release()||
    live.provider!==person.provider||live.account!==person.accountId||live.model!==person.config.model||
    !['os','release','provider','account','model','cli','policy','binary'].every(k=>typeof live[k]==='string'&&live[k]&&live[k]===proof[k])||
    !required.every(k=>proof[k]===true))return
 return JSON.stringify([live.os,live.release,live.cli,live.binary,live.policy,live.account,live.provider,live.model])
}

export async function runCopy({host,person,identity,job,allowed,prompt,signal,thread,onUsage}){
 if(!identity||verifiedRuntime(host,person)!==identity)throw Error('격리 환경 검증이 만료됐습니다.')
 checkScope(job)
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-copy-'))
 const dirs=new Set(),files=Object.keys(job.before)
 try{
  for(const name of files){
   if(!allowed(name))throw Error('허용되지 않은 실행 사본 경로입니다.')
   const file=path.join(cwd,name)
   for(let d=path.posix.dirname(name);d!=='.';d=path.posix.dirname(d))dirs.add(d)
   fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
   const text=job.feedback?.previous?.[name]??job.before[name]
   if(text!==null)fs.writeFileSync(file,guard(text),{flag:'wx',mode:job.edit.includes(name)?0o600:0o400})
  }
  const root=fs.lstatSync(cwd)
  signal.throwIfAborted()
  // The adapter resolves only after all writers exit, including on disconnect.
  const result=await host.run({cwd,identity,prompt,signal,thread,onUsage,env:{},tools:['read','search','edit'],edit:[...job.edit]})
  signal.throwIfAborted()
  const end=fs.lstatSync(cwd)
  if(result?.stopped!==true||!end.isDirectory()||root.ino!==end.ino||root.dev!==end.dev)throw Error('실행 종료 또는 사본 확인 실패')
  const after=Object.create(null)
  function read(dir=''){
   for(const entry of fs.readdirSync(path.join(cwd,dir))){
    const name=dir?dir+'/'+entry:entry,file=path.join(cwd,name),stat=fs.lstatSync(file)
    if(stat.isDirectory()&&dirs.has(name)){read(name);continue}
    if(!stat.isFile()||stat.nlink!==1||stat.size>256000||!Object.hasOwn(job.before,name))throw Error('사본에 허용 외 파일 또는 연결이 있습니다.')
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(fs.readFileSync(file))
    if(text.includes('\0'))throw Error('텍스트 형식을 확인하세요.')
    after[name]=guard(text)
   }
  }
  read()
  checkScope({...job,after,candidateHash:null})
  const changed=files.filter(n=>job.before[n]!==after[n])
  if(!changed.length)throw Object.assign(Error('저장된 수정 내용이 없습니다.'),{uncertain:!!result.disconnected})
  return {files:changed.map(path=>({path,content:after[path]})),digest:fingerprint(after),summary:guard(String(result.summary||'').slice(0,800)),disconnected:!!result.disconnected,session:result.session}
 }finally{fs.rmSync(cwd,{recursive:true,force:true,maxRetries:3})}
}
