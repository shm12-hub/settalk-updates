import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {guard} from './sensitive.mjs'
import {limitedStream} from './providers/index.mjs'

export const fingerprint=value=>createHash('sha256').update(value).digest('hex')
export function compileCron(expr){
 const fail=()=>{throw Error('5필드 크론식과 최소 15분 간격을 확인하세요.')}
 const fields=String(expr).trim().split(/\s+/)
 if(fields.length!==5||String(expr).length>180)fail()
 const sets=fields.map((field,i)=>{
  const min=[0,0,1,1,0][i],max=[59,23,31,12,7][i],out=new Set()
  for(const item of field.split(',')){
   const m=/^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(item)
   if(!m||m[1]==='*'&&m[2])fail()
   const a=m[1]==='*'?min:+m[1],b=m[2]?+m[2]:m[1]==='*'||m[3]?max:a,step=+(m[3]||1)
   if(a<min||b>max||a>b||step<1)fail()
   for(let k=a;k<=b;k+=step)out.add(i===4&&k===7?0:k)
  }
  return out
 })
 const [minutes,hours,days,months,week]=sets
 const times=[...hours].flatMap(h=>[...minutes].map(m=>h*60+m)).sort((a,b)=>a-b)
 if(times.some((t,i)=>t-(i?times[i-1]:times.at(-1)-1440)<15))fail()
 return now=>{
  const day=new Date(now)
  day.setHours(0,0,0,0)
  for(let i=0;i<3000;i++,day.setDate(day.getDate()+1)){
   if(!months.has(day.getMonth()+1))continue
   const dom=days.has(day.getDate()),dow=week.has(day.getDay())
   if(!(fields[2]==='*'||fields[4]==='*'?dom&&dow:dom||dow))continue
   for(const t of times){
    const at=new Date(day);at.setMinutes(t)
    if(+at>now&&at.getHours()===Math.floor(t/60))return +at
   }
  }
  fail()
 }
}
export function folderPath(input){
 if(typeof input!=='string'||!path.isAbsolute(input)||/^[/\\]{2}/.test(input)||input.split(/[\\/]/).some(s=>/^([.]git|node_modules|[.]settalk|[.][.])$/i.test(s)))throw Error('감시 폴더를 확인하세요.')
 const dir=fs.realpathSync(input)
 if(dir!==path.resolve(input)||dir===path.parse(dir).root||!fs.lstatSync(dir).isDirectory())throw Error('로컬 일반 폴더만 선택하세요.')
 return dir
}
export function documentEvent(dir,name){
 if(!name||name.startsWith('.')||/[\\/:]/.test(name)||!/[.](md|txt|csv|pdf|log)$/i.test(name))return
 const file=path.join(folderPath(dir),name),s=fs.lstatSync(file,{throwIfNoEntry:false})
 if(!s?.isFile()||s.nlink!==1||s.size>5000000)return
 const data=fs.readFileSync(file)
 return {key:fingerprint(data),goal:guard('신규 문서 요약 요청 · '+name+' · 원문을 확인한 뒤 첨부하세요.')}
}
export function watchFolder(dir,enqueue){
 const timers=new Map()
 const watcher=fs.watch(folderPath(dir),(event,name)=>{
  if(!name||event!=='rename')return
  clearTimeout(timers.get(name))
  timers.set(name,setTimeout(()=>{
   timers.delete(name)
   try{const item=documentEvent(dir,name);if(item)enqueue(item)}catch{}
  },3000))
 })
 watcher.on('error',()=>watcher.close())
 return ()=>{watcher.close();for(const t of timers.values())clearTimeout(t)}
}
export async function pollRepo(repo,state,enqueue,request=fetch,now=Date.now()){
 if(!/^[a-z0-9_-]+\/[a-z0-9_.-]+$/i.test(repo)||repo.includes('..'))throw Error('owner/repo 형식으로 입력하세요.')
 if(state.last&&now-state.last<300000)return
 state.last=now
 for(const kind of ['issues','actions/runs']){
  const r=await request('https://api.github.com/repos/'+repo+'/'+kind+'?per_page=30',{headers:state[kind]&&state[kind]!=='*initial*'?{'If-None-Match':state[kind]}:{},signal:AbortSignal.timeout(10000),redirect:'error'})
  if(r.status===304)continue
  if(!r.ok)throw Error('저장소 확인 실패')
  const data=JSON.parse(await limitedStream(r.body,2000000))
  for(const item of data.workflow_runs||data){
   if(kind!=='issues'&&item.conclusion!=='failure')continue
   const type=kind==='issues'?item.pull_request?'PR':'이슈':'CI 실패'
   const id=item.number||item.id
   if(Number.isSafeInteger(id)&&state[kind])enqueue({key:fingerprint(repo+type+item.id),goal:repo+' '+type+' #'+id+' 분석',initial:false})
   else if(Number.isSafeInteger(id))enqueue({key:fingerprint(repo+type+item.id),initial:true})
  }
  state[kind]=r.headers.get('etag')||'*initial*'
 }
}
