import {browserRecord} from '../desktop/app/worker/board.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
import {secretary} from '../desktop/app/secretary.mjs'

import {reportOffice} from '../desktop/app/sync.mjs'
let dir=fs.mkdtempSync(path.join(os.tmpdir(),'coordinator-')),main=storage(dir),dev=storage(path.join(dir,'dev'),'settalk-development')
const real=Date.now
let now=real(),desk=secretary(main,dev)
Date.now=()=>now
const api=(op,d)=>office(main.DB,d.ticket?null:'settalk-personal',op,d)
const cmd=(op,d={})=>desk.command({...d,op})
const get=id=>cmd('view').jobs.find(j=>j.id===id)
const ref=(user,key)=>({ticket:user.ticket,id:key,stage:'draft'})
async function join(name,apiCall=api){
 const user=await apiCall('invite',{name,provider:'codex',role:name})
 await apiCall('enter',{ticket:user.ticket,connector:'codex',chatVersion:1,catalog:[{model:'demo',efforts:['high']}],config:{model:'demo',effort:'high'}})
 return user
}
function restart(){
 desk.close();main.close();dev.close()
 main=storage(dir);dev=storage(path.join(dir,'dev'),'settalk-development')
 desk=secretary(main,dev)
}
const card=()=>main.readOffice().cards[0]
try{
 const a=await join('작성'),b=await join('검토')
 const sandbox=storage(path.join(dir,'quick')),quick=secretary(sandbox,null)
 try{
  const quickApi=(op,d)=>office(sandbox.DB,d.ticket?null:'settalk-personal',op,d)
  const a=await join('담당',quickApi),b=await join('검수',quickApi)
  const testId=crypto.randomUUID()
  await office(sandbox.DB,'settalk-personal','board',{action:'new',requestId:testId,level:1,project:'일반 업무',text:'보관'})
  assert.equal(quick.command({op:'view'}).jobs.length,0)
  const request={op:'card-run',id:testId,officeScope:0,version:1,autoAssign:a.id,autoReview:b.id}
  assert.throws(()=>quick.command({...request,autoReview:a.id}))
  assert.throws(()=>quick.command({...request,autoAssign:'unknown'}))
  quick.command(request)
  assert.throws(()=>quick.command(request))
  assert.equal(sandbox.readOffice().cards[0].reviewer,b.id)
  assert.equal(quick.command({op:'view'}).jobs.length,1)
 }finally{quick.close();sandbox.close()}
 const save=(requestId=crypto.randomUUID())=>api('board',{action:'new',requestId,project:'모의',level:4,text:'연결 확인',assignee:a.id,reviewer:b.id})
 const token=crypto.randomUUID()
 await Promise.all([save(token),save(token)])
 assert.equal(main.readOffice().cards.length,1)
 assert.equal(cmd('view').jobs.length,0)
 const start={officeScope:0,id:card().id,version:card().version}
 assert.throws(()=>cmd('card-run',{...start,officeScope:1}))
 cmd('card-run',start)
 assert.throws(()=>cmd('card-run',start))
 const id=card().run.id
 const act=(op,extra={})=>cmd(op,{officeScope:0,id,index:0,rev:card().run.rev,...extra})
 await assert.rejects(api('board',{action:'start',id:start.id,version:card().version}))
 async function respond(person,data){
  now+=2000;desk.tick()
  const t=get(id).tasks[0]
  assert.equal(t.call?.id,person.id,JSON.stringify(t))
  const r=ref(person,t.call.key)
  await api('chat-start',r)
  await api('chat-end',{...r,...data})
  await assert.rejects(api('chat-end',{...r,...data}))
 }
 await respond(a,{text:'초안 결과'})
 await respond(b,{failed:true,reason:'network'})
 assert.equal(card().result,'초안 결과')
 assert.match(card().run.reason,/네트워크/)
 assert.throws(()=>act('accept'))
 restart()
 const rev=card().run.rev
 act('retry')
 assert.throws(()=>act('retry',{rev}))
 await respond(b,{text:'통과\n자료와 일치합니다.'})
 assert.equal(card().run.used,3)
 assert.equal(card().stage,'approve')
 const entry={id:crypto.randomUUID(),owner:a.id,kind:'button',observed:false,at:now,origin:'https://shop.example'}
 const attach=()=>api('board',{action:browserRecord,id:card().id,version:card().version,entry})
 await attach()
 await assert.rejects(attach())
 assert.equal(card().stage,'approve')
 assert.match(card().browserEvents[0].text,/결과 미확인/)
 const backup=main.backup()
 await api('company',{op:'shift',off:true})
 const transfer=main.transfer()
 await api('company',{op:'shift',off:false})
 for(const person of [a,b])await api('state',{ticket:person.ticket})
 for(const pack of [backup,transfer]){
  const dest=storage(path.join(dir,pack.format)),copied=secretary(dest,null)
  try{
   const invalid=structuredClone(pack)
   invalid.data.cards[0].browserEvents=[null]
   assert.throws(()=>dest.restore(invalid),/브라우저 기록/)
   if(pack.images){
    assert.throws(()=>dest.restore({...pack,images:[{id:'bad'}]}))
    assert.equal(copied.command({op:'view'}).jobs.length,0)
   }
   dest.restore(pack)
   const copy=dest.readOffice().cards[0]
   assert.equal(copy.result,'초안 결과')
   assert.equal(copy.browserEvents[0].id,entry.id)
   const args={id:copy.run.id,officeScope:0,rev:copy.run.rev,index:0}
   assert.ok(copied.command({...args,op:'card-history'}).events.some(x=>x.text.includes('일치')))
   const op=pack.images?'cancel':'accept'
   copied.command({...args,op})
   assert.equal(dest.readOffice().cards[0].run.closed,pack.images?'취소':'확정')
   assert.throws(()=>copied.command({...args,op}))
  }finally{copied.close();dest.close()}
 }
 console.log('PASS restored approval, cancellation, history, duplicate refusal and atomic rollback')
 const report=reportOffice('main','테스트',main.readOffice(),cmd('view').jobs,0)
 assert.equal(report.rows.filter(r=>r.title.includes('연결 확인')).length,1)
 assert.ok(report.rows[0].parts.some(([k,v])=>k==='검토 근거'&&v.includes('일치')))
 assert.ok(report.rows[0].parts.some(([k,v])=>k==='브라우저 기록'&&v.includes('shop.example')))
 assert.ok(report.rows[0].parts.some(([k,v])=>k==='팀'&&v==='경영실'))
 assert.equal(reportOffice('dev','테스트',{},cmd('view').jobs,1).rows.length,0)
 assert.equal(card().result,'초안 결과')
 assert.throws(()=>act('accept',{officeScope:1}))
 act('revise',{text:'추가 근거'})
 await respond(a,{text:'보완한 결과'})
 await respond(b,{text:'통과\n추가 근거 확인'})
 act('accept')
 assert.throws(()=>act('accept'))
 restart()
 assert.equal(card().stage,'done')
 assert.equal(card().result,'보완한 결과')
 assert.match(card().feedback,/추가 근거 확인/)
 assert.ok(act('card-history').events.some(x=>x.text==='초안 결과'))
 assert.equal(dev.readOffice()?.cards?.length||0,0)
 await save()
 cmd('card-run',{officeScope:0,id:card().id,version:1})
 const other=card().run.id
 now+=2000;desk.tick()
 const r=ref(a,get(other).tasks[0].call.key)
 await api('chat-start',r)
 await api('chat-end',{...r,text:'보존할 결과'})
 cmd('cancel',{officeScope:0,id:other,rev:card().run.rev})
 restart();desk.tick()
 assert.equal(card().result,'보존할 결과')
 assert.equal(get(other).closed,'취소')
 assert.equal(get(other).tasks[0].call,undefined)
 await save()
 cmd('card-run',{officeScope:0,id:card().id,version:1})
 const current=card().run.id
 now+=2000;desk.tick()
 const request=ref(a,get(current).tasks[0].call.key)
 await api('chat-start',request);await api('chat-end',{...request,text:'검토 대기 중'})
 await api('remove',{id:b.id})
 const alt=await join('대체검토')
 desk.tick()
 assert.equal(card().run.reassign,true)
 const assignment={id:current,index:0,person:alt.id,rev:card().run.rev,officeScope:0}
 assert.throws(()=>cmd('assign',{...assignment,person:a.id}))
 cmd('assign',assignment)
 assert.throws(()=>cmd('assign',assignment))
 assert.equal(get(current).tasks[0].call.id,alt.id)
 assert.equal(card().result,'검토 대기 중')
 const isolated=storage(path.join(dir,'waiting')),copy=secretary(isolated,null)
 try{
  isolated.restore(main.backup())
  copy.tick()
  const pending=copy.command({op:'view'}).jobs.find(j=>j.id===current)
  assert.ok(pending.tasks[0].problem)
  assert.ok(!pending.tasks[0].call)
  assert.equal(isolated.readOffice().cards.find(x=>x.run.id===other).run.closed,'취소')
 }finally{copy.close();isolated.close()}
 console.log('PASS reviewer replacement, retained output and no automatic replay on transfer')
 console.log('PASS card lifecycle, office, failure, retry, revision, approval, restart, duplicate and cancellation')
}finally{desk.close();main.close();dev.close();Date.now=real;fs.rmSync(dir,{recursive:true,force:true})}
