import {compileCron} from './triggers.mjs'
import {pcSeat} from './worker/staff-models.js'
import {randomUUID} from 'node:crypto'
import {guard} from './sensitive.mjs'
const requireOk=(ok,msg)=>{if(!ok)throw Error(msg)}
export function nextRun(r,now){
 if(r.every==='cron')return compileCron(r.cron)(now)
 const [h,m]=r.time.split(':').map(Number)
 const d=new Date(now)
 d.setHours(h,m,0,0)
 for(let n=0;n<9;n++){
  if(d.getTime()>now&&(r.every==='daily'||(r.every==='weekdays'&&d.getDay()>0&&d.getDay()<6)||(r.every==='weekly'&&d.getDay()===r.day)))return d.getTime()
  d.setDate(d.getDate()+1)
 }
 throw Error('요일과 시간을 확인하세요.')
}
export function routine(d,now,clean){
 requireOk([0,1].includes(d.scope)&&['daily','weekdays','weekly','cron'].includes(d.every)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)&&typeof d.time==='string','예약 시간과 사무실을 확인하세요.')
 requireOk(d.every!=='weekly'||Number.isInteger(d.day)&&d.day>=0&&d.day<=6,'요일을 확인하세요.')
 requireOk(Array.isArray(d.steps)&&d.steps.length<=4,'업무 단계는 최대 4개까지 가능해요.')
 const r={id:randomUUID(),scope:d.scope,goal:clean(d.goal,1200),steps:d.steps.map(x=>clean(x,500)),every:d.every,time:d.time,day:d.every==='weekly'?d.day:0,enabled:true,criteria:d.criteria?clean(d.criteria,600):''}
 if(r.every==='cron')r.cron=String(d.cron||'').trim()
 r.next=nextRun(r,now)
 return r
}
export function chooseHeads(people,prefs,legacy){
 return people.map(({staff},i)=>{
  const id=prefs[i]??(staff.some(a=>a.id===legacy)?legacy:'')
  if(id)return id
  const pool=staff.filter(a=>pcSeat(a.provider)&&a.model)
  const score=a=>Number(/비서|총괄|오케스트레이터/.test(a.name+' '+a.role))*8+Number(a.online)*4+Number(!!a.lead)*2+Number(/neon/.test(a.model))
  return pool.sort((a,b)=>score(b)-score(a))[0]?.id||''
 })
}
export function automaticJob(d,people,heads,memo,step,clean){
 const i=d.scope
 requireOk([0,1].includes(i),'사무실을 확인하세요.')
 const chief=heads[i],staff=people[i].staff
 const lead=staff.find(a=>a.id===chief)
 requireOk(lead,'비서실 설정에서 담당자를 확인하세요.')
 const staffCount=staff.filter(a=>a.model&&pcSeat(a.provider)).length
 const review=staffCount>=2
 const goal=clean(d.goal, d.source==='chat'?2000:1200)
 const j={id:d.id,spaces:[i],goal,chief,leadSpace:i,source:d.source,at:Date.now(),rev:0,used:0,cap:12,review,isolate:true,strict:false,high:false,memo:guard(memo),criteria:d.criteria||'',format:'text',merge:false,assist:false}
 if(d.steps?.length){
  j.tasks=d.steps.map((name,index)=>step(i,goal+'\n'+(index+1)+'단계 · '+name,index?[index-1]:[]))
 }else if(staffCount>1){
  j.tasks=[step(i,goal,[],0)]
 }else{
  j.tasks=[{...step(i,goal),fixed:chief}]
 }
 return j
}
