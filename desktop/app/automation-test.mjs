import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {nextRun} from './automation.mjs'
import {secretary} from './secretary.mjs'
import {storage} from './server.mjs'
import {office} from './worker/office.js'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-rules-'))
const real=Date.now
let clock=new Date(2026,11,18,8,59).getTime()
Date.now=()=>clock
const uid=['settalk-personal','settalk-development']
const env=[storage(dir),storage(path.join(dir,'development'),uid[1])]
const request=(i,op,d={})=>office(env[i].DB,d.ticket?null:uid[i],op,d)
const staff=[]
let desk=secretary(...env)
const cmd=d=>desk.command(d),view=()=>cmd({op:'view'})
async function join(i,name,provider){
 const {ticket,id}=await request(i,'invite',{provider,name,role:'비서'})
 const config={model:'model-'+i+provider,effort:'high'}
 await request(i,'enter',{ticket,connector:provider,chatVersion:1,catalog:[{model:config.model,efforts:['high']}],config})
 staff.push({id,ticket,i});return id
}
function step(job,i=0){return view().jobs.find(j=>j.id===job).tasks[i]}
async function respond(job,text,index=0){
 desk.tick()
 const c=step(job,index).call
 assert(c)
 const {ticket,i}=staff.find(a=>a.id===c.id)
 const data={ticket,id:c.key,stage:'draft'}
 const q=await request(i,'chat-start',data)
 await request(i,'chat-end',{...data,text})
 return q.text
}
try{
 const a=await join(0,'기본장','agy'),b=await join(1,'개발장','codex')
 await join(0,'검수자','codex')
 cmd({op:'prefs',heads:[a,b],memo:'공통'})
 assert.deepEqual(view().chiefs,[a,b])
 assert.throws(()=>cmd({op:'prefs',heads:[b,a]}))
 const orderId=crypto.randomUUID(),text='시장 분석'
 await request(0,'send',{text,orderId})
 await request(0,'send',{text,orderId})
 assert.equal((await request(0,'state')).log.filter(m=>m.orderId===orderId).length,1)
 assert.equal(step(orderId).call.id,a)
 await respond(orderId,'[{"office":0,"task":"시장 분석","after":[]}]')
 await respond(orderId,'작성본')
 const review=await respond(orderId,'통과\n근거 확인')
 assert(!review.includes('공통'))
 assert.equal(step(orderId).phase,5)
 const order2=crypto.randomUUID()
 await request(1,'send',{text:'개발 계획',orderId:order2})
 assert.equal(step(order2).call.id,b)
 await respond(order2,'완료')
 await request(0,'send',{text:'일반 대화'})
 await request(0,'send',{text:'개인 대화',to:a})
 assert.equal(view().jobs.length,2)
 await assert.rejects(request(0,'send',{text:'private',to:a,orderId:crypto.randomUUID()}))
 await assert.rejects(request(0,'send',{text:'password=123456789',orderId:crypto.randomUUID()}))
 assert.equal(view().jobs.length,2)
 console.log('PASS chat once, ordinary chat and DM exclusion, office-specific leads and independent review')
 const rule={op:'routine-add',scope:1,goal:'개발 점검',steps:['확인','요약'],every:'weekdays',time:'09:00'}
 const r=cmd(rule).routines[0]
 assert.throws(()=>cmd(rule))
 assert.throws(()=>cmd({...rule,time:'24:00'}))
 assert.equal(r.next,clock+60000)
 assert.equal(new Date(nextRun({...rule,every:'weekly',day:1},clock)).getDay(),1)
 clock+=60000
 await request(1,'state',{ticket:staff[1].ticket})
 desk.tick();desk.tick()
 let data=view(),job=data.routines[0].lastJob
 assert.equal(data.jobs.length,3)
 assert.equal(new Date(data.routines[0].next).getDay(),1)
 assert.equal(step(job,1).wait,'선행 결과 대기')
 await respond(job,'첫 결과')
 assert((await respond(job,'최종 결과',1)).includes('첫 결과'))
 desk.close();desk=secretary(...env)
 clock+=10*86400000
 desk.tick();desk.tick()
 assert.equal(view().jobs.length,4)
 assert.throws(()=>cmd({op:'routine-run',id:r.id}))
 cmd({op:'routine-toggle',id:r.id,enabled:false})
 clock+=7*86400000;desk.tick()
 assert.equal(view().jobs.length,4)
 cmd({op:'routine-toggle',id:r.id,enabled:true})
 assert(view().routines[0].next>clock)
 cmd({op:'routine-delete',id:r.id})
 assert.equal(view().routines.length,0)
 console.log('PASS weekday, weekly, ordered workflow, restart, one catch-up, overlap, pause, resume and delete')
}finally{Date.now=real;desk.close();env.forEach(e=>e.close());fs.rmSync(dir,{recursive:true,force:true})}
