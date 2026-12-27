import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
import {secretary} from '../desktop/app/secretary.mjs'
const base=fs.mkdtempSync(path.join(os.tmpdir(),'harness-'))
const uid=['settalk-personal','settalk-development']
const stores=[storage(base),storage(path.join(base,'dev'),uid[1])]
let desk=secretary(...stores)
const api=(i,op,d={})=>office(stores[i].DB,d.ticket?null:uid[i],op,d)
const view=()=>desk.command({op:'view'})
async function join(i,name,guide,provider='codex'){
 const u=await api(i,'invite',{name,role:'담당',provider})
 await api(i,'enter',{ticket:u.ticket,...(provider==='codex'?{connector:provider,chatVersion:1,config:{model:'fake-model',effort:'high'},catalog:[{model:'fake-model',efforts:['high']}]}:{})})
 const s=await api(i,'state')
 const edit={action:'guide',expectedOffice:s.officeCode,id:u.id,rank:'직원',staffVersion:s.staffVersion,guide}
 await api(i,'board',edit)
 await assert.rejects(api(i,'board',edit))
 await assert.rejects(api(i,'board',{...edit,staffVersion:s.staffVersion+1,guide:'password=123456789'}))
 assert.equal((await api(i,'state')).org[u.id].guide,guide)
 return u
}
try{
 const a=await join(0,'작성자','작성전용'+'가'.repeat(900)),b=await join(0,'검토자','검토전용'),c=await join(1,'작성자','개발전용'),ext=await join(0,'외부','외부전용','browser')
 const save={op:'policy',harness:'양쪽공통',checklist:'검증기준',policyVersion:0}
 desk.command(save)
 assert.throws(()=>desk.command(save))
 desk.close();desk=secretary(...stores)
 assert.equal(view().policyVersion,1)
 for(const [i,u,own] of [[0,a,'작성전용'],[1,c,'개발전용']]){
  const {id}=await api(i,'send',{text:'@작성자 요청'})
  const ref={id,ticket:u.ticket,stage:'draft'}
  const {text}=await api(i,'chat-start',ref)
  for(const marker of ['양쪽공통','검증기준',own])assert(text.includes(marker))
  assert(!text.includes('검토전용'))
  assert(!JSON.stringify((await api(i,'state')).log).includes(own))
  assert(desk.forStaff(stores[i],u.id).includes(own))
  await api(i,'chat-end',{...ref,text:'완료'})
 }
 await api(0,'send',{text:'@외부 요청'})
 const incoming=(await api(0,'state',{ticket:ext.ticket})).questions[0]
 assert(incoming.text.includes('외부전용')&&!incoming.text.includes('작성전용'))
 await api(0,'board',{action:'scope-guide',scope:'office',version:0,guide:'부서공통'})
 const level=(await api(0,'state')).team.find(t=>t.id===a.id).level
 await api(0,'board',{action:'scope-guide',scope:'room',level,version:1,guide:'방전용'})
 assert(desk.forStaff(stores[0],a.id).includes('방전용'))
 assert(!desk.forStaff(stores[1],c.id).includes('부서공통'))
 const rule={scope:0,owner:a.id,planner:a.id,model:'',revision:0,goal:'작성',minutes:15,enabled:false,review:true}
 desk.command({...rule,op:'individual-save'})
 desk.command({...rule,op:'individual-run',revision:view().individual[0].revision})
 for(const [u,response] of [[a,'[{"office":0,"task":"최종본","after":[]}]'],[a,'완성본'],[b,'반려\n결함'],[a,'수정본'],[b,'통과\n완료']]){
  desk.tick()
  const t=view().jobs[0].tasks[0],ref={ticket:u.ticket,id:t.call.key,stage:'draft'}
  const {text}=await api(0,'chat-start',ref)
  assert(text.includes('검증기준')&&text.includes(u===a?'작성전용':'검토전용'))
  for(const label of ['양쪽공통','부서공통','방전용'])assert.equal(text.includes(label),u===a)
  assert(!text.includes(u===a?'검토전용':'작성전용'))
  await api(0,'chat-end',{...ref,text:response})
 }
 assert.equal(view().jobs[0].closed,'실행 완료')
 assert(view().jobs[0].tasks[0].history.every(e=>e.applied.includes('개인')))
 console.log('PASS shared and employee policy persistence, stale edit, isolation, external inbox, both offices, plan, revision and blind review')
}finally{desk.close();for(const store of stores)store.close();fs.rmSync(base,{recursive:true,force:true})}
