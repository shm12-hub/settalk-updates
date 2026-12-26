import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage,create} from './server.mjs'
import {office} from './worker/office.js'
import {tick} from './sync.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mobile-dev-'))
const uid='settalk-development',main=storage(dir),dev=storage(path.join(dir,'dev'),uid)
const extra='a'.repeat(24),folder=path.join(dir,'offices',extra)
fs.mkdirSync(folder,{recursive:true});fs.writeFileSync(path.join(folder,'ready'),'')
const server=create(main,'sample',()=>{},dev)
const api=(op,d={})=>office(dev.DB,d.ticket?null:uid,op,d)
const grant=crypto.randomUUID(),space='development'
let inbox
async function run(action,fields={},id=crypto.randomUUID(),enabled=true){
 let result
 const q={id,kind:['accept','revise','pause','resume','urgent','normal'].includes(action)?'approve':'ask',body:{action,space,grant,...fields}}
 await tick(main,async(url,rows)=>{
  if(url==='rpc/st_poll')return action?q:{}
  if(url.startsWith('st_commands'))result=rows.result
  else inbox=rows.find(x=>x.slot==='work').payload.inbox
 },'device',{},true,enabled?grant:'')
 return result
}
try{
 await office(main.DB,'settalk-personal','state',{})
 const {ticket,id}=await api('invite',{name:'개발총괄',provider:'codex',role:'개발'})
 await api('enter',{ticket,connector:'codex',chatVersion:1,catalog:[{model:'model-test',efforts:['high']}],config:{model:'model-test',effort:'high'}})
 const key=crypto.randomUUID(),chat={text:'개발 질문',recipient:id}
 assert.match(await run('chat',chat,key,false),/확인 필요/)
 assert(!inbox.grant&&!inbox.offices[1].chat)
 assert.match(await run('chat',chat,key),/전달/)
 assert.match(await run('chat',chat,key),/이미 처리/)
 assert.equal(inbox.offices[1].chat.room.length,1)
 assert.match(await run('chat',{...chat,space:'missing'}),/확인 필요/)
 assert.match(await run('chat',{space:extra,text:'추가 사무실',recipient:'team'}),/전달/)
 assert.equal(inbox.offices.find(o=>o.id===extra).chat.talk.at(-1).text,'추가 사무실')
 assert.equal(main.readOffice().log.length,0)
 assert.match(await run('project',{text:'프로젝트 검증',lead:id}),/프로젝트 시작/)
 async function answer(text){
  const p=(await api('state')).development
  const data={ticket,id:p.steps[p.index].request,stage:'draft'}
  await api('chat-start',data);await api('chat-end',{...data,text})
 }
 await answer('/배정 1 화면 구현')
 await answer('화면 초안')
 await answer('검토 완료')
 const review=async()=>{
  await run()
  const r=inbox.offices[1].rows.find(r=>r.version)
  assert(r)
  return {key:r.key,version:r.version}
 }
 const v=await review()
 assert.match(await run('revise',{...v,text:'색상 변경'}),/수정 요청/)
 await answer('색상 수정 완료')
 assert.match(await run('accept',v),/확인 필요/)
 assert.match(await run('accept',await review()),/승인 완료/)
 assert.equal(dev.readOffice().devHistory[0].status,'완료')
 await api('board',{action:'new',project:'테스트',text:'카드',level:2,assignee:id})
 const submit=async()=>{
  for(const action of ['start','submit']){
   const c=dev.readOffice().cards[0]
   await api('board',{action,id:c.id,version:c.version,text:'검토용 결과'})
  }
 }
 await submit()
 const card=await review()
 assert.match(await run('revise',{...card,text:'보완 요청'}),/수정 요청/)
 await submit()
 assert.match(await run('accept',card),/확인 필요/)
 assert.match(await run('accept',await review()),/승인 완료/)
 assert.equal(dev.readOffice().cards[0].stage,'done')
 console.log('PASS mobile grant, isolated offices, duplicate, development, revision, stale approval, cards')
 const qa=await api('invite',{name:'검증자',provider:'codex',role:'품질'})
 await api('enter',{ticket:qa.ticket,connector:'codex',chatVersion:1,catalog:[{model:'model-test',efforts:['high']}],config:{model:'model-test',effort:'high'}})
 const scope={lead:id,auditor:qa.id,text:'내부 요청 상세',criteria:'세션 유지 검증'}
 assert.match(await run('project',{...scope,auditor:id}),/확인 필요/)
 assert.match(await run('project',scope),/시작/)
 await answer('/배정 1 내부 작업 이력')
 await answer('공유 금지 초안')
 await answer('최종 결과 1')
 async function audit(text){
  const p=(await api('state')).development,t=p.steps[p.index]
  assert.equal(t.type,'audit')
  const data={ticket:qa.ticket,id:t.request,stage:'draft'}
  const request=await api('chat-start',data)
  assert.match(request.text,/세션 유지 검증/)
  assert.match(request.text,/최종 결과/)
  assert.doesNotMatch(request.text,/공유 금지 초안|내부 작업 이력|내부 요청 상세/)
  await api('chat-end',{...data,text})
 }
 const devAction=(op,data={})=>{
  const p=dev.readOffice().development
  return api('development',{op,id:p.id,index:p.index,lead:p.lead,request:p.steps[p.index].request,...data})
 }
 await audit('판정 없음')
 assert.equal(dev.readOffice().development.status,'확인 필요')
 await assert.rejects(devAction('finish'))
 await assert.rejects(devAction('retry',{owner:id}))
 await devAction('retry',{owner:qa.id})
 for(let n=0;n<2;n++){
  await audit('반려\n테스트 보완')
  await answer('최종 결과 '+(n+2))
 }
 await audit('반려\n오류 복구 미흡')
 assert.equal(dev.readOffice().development.status,'확인 필요')
 await assert.rejects(devAction('finish'))
 await devAction('revise',{text:'복구 시나리오 추가'})
 await answer('최종 결과 4')
 await audit('통과\n검증 근거 확인')
 assert.match(await run('accept',await review()),/승인 완료/)
 await api('development',{op:'start',writer:id,reviewer:id,auditor:qa.id,goal:'요청',criteria:scope.criteria})
 for(const text of ['요건','초안','검토','최종 결과 수동'])await answer(text)
 await audit('통과\n기준 충족')
 await devAction('finish')
 console.log('PASS isolated developer gate, malformed verdict, capped corrections, manual and lead workflows')
 const desk=(await main.mobileSpaces()).get(space).desk
 const order=crypto.randomUUID()
 const read=()=>desk.command({op:'view'}).jobs.find(j=>j.id===order)
 desk.command({op:'submit',id:order,scope:1,goal:'보고서',cap:8})
 async function complete(text){
  const call=read().tasks[0].call
  const d={ticket:call.id===id?ticket:qa.ticket,id:call.key,stage:'draft'}
  await api('chat-start',d);await api('chat-end',{...d,text})
 }
 await complete('초안입니다')
 const first=await review(),receipt=crypto.randomUUID()
 assert.equal(first.key,'desk:'+order)
 assert.match(await run('revise',{...first,text:'수정해 주세요'},receipt),/수정 요청/)
 assert.match(await run('revise',{...first,text:'수정해 주세요'},receipt),/이미 처리/)
 await complete('수정한 결과입니다')
 assert.match(await run('accept',first),/확인 필요/)
 assert.match(await run('accept',await review()),/결과 확정/)
 assert.equal(read().status,'확정')
 const {dispatchOrder}=await import('./secretary.mjs')
 const tasks=[[],[],[1],[2]].map((deps,i)=>({deps,i,phase:1}))
 assert.deepEqual(dispatchOrder(tasks).map(t=>t.i),[1,2,0,3])
 assert.equal(tasks[3].deps[0],2)
 console.log('PASS mobile secretary decisions, stale and duplicate protection, dependency priority')
 const rule={scope:1,owner:qa.id,planner:qa.id,revision:0,model:'',goal:'승인 후 다음 단계',minutes:15,enabled:true,approval:true}
 assert.throws(()=>desk.command({...rule,op:'individual-save',post:true}))
 const saved=desk.command({...rule,op:'individual-save'}).individual.find(r=>r.owner===qa.id)
 const runView=desk.command({...rule,op:'individual-run',revision:saved.revision})
 const job=runView.jobs.find(j=>j.individual)
 const control=async()=>{
  await run()
  const row=inbox.offices.find(o=>o.id===space).rows.find(x=>x.key==='desk:'+job.id)
  return {key:row.key,version:row.control.version}
 }
 const old=await control(),pauseReceipt=crypto.randomUUID()
 assert.match(await run('pause',old,pauseReceipt),/일시 정지/)
 assert.match(await run('pause',old,pauseReceipt),/이미 처리/)
 assert.match(await run('resume',old),/확인 필요/)
 assert.match(await run('resume',await control()),/재개/)
 const originalPriority=await control()
 assert.match(await run('urgent',originalPriority),/우선 배정/)
 assert.match(await run('normal',originalPriority),/확인 필요/)
 assert.match(await run('normal',await control()),/일반 순서/)
 console.log('PASS mobile priority and stale command')
 console.log('PASS mobile pause, stale command, duplicate and resume')
 const finish=async text=>{
  desk.tick()
  const task=desk.command({op:'view'}).jobs.find(x=>x.id===job.id).tasks.find(t=>t.call)
  const data={ticket:qa.ticket,id:task.call.key,stage:'draft'}
  await api('chat-start',data);await api('chat-end',{...data,text})
 }
 await finish('[{"office":1,"task":"검증","after":[]}]')
 await finish('개별 자동화 검증')
 const current=()=>desk.command({op:'view'}).individual.find(r=>r.owner===qa.id)
 assert(current().hold&&current().next===0)
 assert.match(await run('revise',{...await review(),text:'보완'}),/수정 요청/)
 await finish('보완한 결과')
 assert(current().hold)
 assert.match(await run('accept',await review()),/결과 확정/)
 assert(!current().hold&&current().next>Date.now())
 console.log('PASS individual approval blocks next run through revision, resumes after acceptance')
}finally{server.emit('close');main.close();dev.close();fs.rmSync(dir,{recursive:true,force:true})}
