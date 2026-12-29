import {randomUUID} from 'node:crypto'
import {guard} from './sensitive.mjs'

export function permissions(mode='safe',swarm,test){
 if(!['safe','edit','ask','auto'].includes(mode)||mode!=='safe'&&!swarm)throw Error('자율 작업은 격리 Git 작업 트리에서만 가능합니다.')
 if(mode==='edit'&&test)throw Error('파일 수정 모드에서는 테스트 실행을 끄세요.')
 return mode
}
export function cleanLog(text){
 try{
  const value=String(text??'').replace(/\x1b\[[0-9;]*[a-z]/gi,'').replace(/(https?:\/\/[^\s?#]+)[?#]\S+/g,'$1')
  if(/authorization|cookie:|private key|(?:token|secret|password|api.key)\s*[:=]|bearer\s/i.test(value))throw Error()
  return guard(value).slice(-2400)
 }catch{return '[인증 정보 숨김]'}
}
// Each execution owns its queue. Neither approvals nor waiting commands survive restart.
export function controls(job,save,notify){
 const abort=new AbortController(),pending=new Map(),granted=new Set(),waiting=new Set()
 const log=(kind,value)=>{
  if(abort.signal.aborted||!value)return
  const rows=job.stream??=[]
  rows.push({at:Date.now(),kind,text:cleanLog(value)})
  if(rows.length>80)rows.shift()
  notify?.()
 }
 const sync=()=>{job.pending=[...pending.values()].map(x=>x.data);save()}
 const ready=async()=>{
  if(job.paused)await new Promise(resolve=>waiting.add(resolve))
  abort.signal.throwIfAborted()
 }
 const resume=()=>{job.paused=false;for(const resolve of waiting)resolve();waiting.clear()}
 const stop=()=>{
  abort.abort(Error('작업 중단'));resume()
  for(const item of pending.values())item.resolve(false)
  pending.clear();job.pending=[]
 }
 async function command(name,onceOnly=false){
  if(job.policy==='plan')throw Error('계획만 모드입니다.')
  if(job.policy==='ask'||job.policy==='safe'&&!(/^(?:오프라인 Docker · (?:tsc --noEmit|eslint [.]|vitest run)$|node(?:[.]exe)? .*--(?:check|test)\b)/.test(name)))onceOnly=true
  await ready()
  if(onceOnly||['ask','edit'].includes(job.mode)&&!granted.has(name)){
   const id=randomUUID()
   const ok=await new Promise(resolve=>{pending.set(id,{data:{id,name,...(onceOnly?{onceOnly}: {})},resolve});sync()})
   if(!ok)throw Object.assign(Error('명령 실행 거부'),{denied:true})
  }
  await ready();log('명령',onceOnly?'MCP 일회 실행':name)
 }
 function action(d){
  if(abort.signal.aborted)throw Error('종료된 작업입니다.')
  if(d.op==='pause')job.paused=true
  else if(d.op==='resume')resume()
  else if(d.op==='steer'){
   if(typeof d.text!=='string'||!d.text.trim()||d.text.length>1200)throw Error('추가 지시를 확인하세요.')
   job.instructions=[...(job.instructions||[]),guard(d.text.trim())].slice(-12)
   log('대표','추가 지시 접수 · 다음 AI 호출부터 적용')
  }else if(d.op==='permit'){
   const item=pending.get(d.nonce)
   if(!item||item.data.onceOnly&&d.choice==='always'||!['once','always','deny'].includes(d.choice))throw Error('만료된 명령입니다.')
   pending.delete(d.nonce)
   if(d.choice==='always')granted.add(item.data.name)
   item.resolve(d.choice!=='deny')
   log('승인 기록',(item.data.onceOnly?'MCP':item.data.name)+' · '+d.choice)
  }else throw Error('지원하지 않는 작업입니다.')
  sync()
 }
 return {signal:abort.signal,command,ready,action,stop,log}
}
