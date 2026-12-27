import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage} from './server.mjs'
import {office} from './worker/office.js'
import {secretary} from './secretary.mjs'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'individual-')),real=Date.now
let now=real()
Date.now=()=>now
const main=storage(home),dev=storage(path.join(home,'dev'),'settalk-development')
const api=(op,d)=>office(main.DB,d.ticket?null:'settalk-personal',op,d)
let desk=secretary(main,dev)
const cmd=(op,d={})=>desk.command({...d,op}),view=()=>cmd('view')
async function join(provider,name){
 const user=await api('invite',{provider,name,role:'기획'})
 const config={model:'default-model',effort:'high'}
 await api('enter',{ticket:user.ticket,...(provider==='codex'?{connector:provider,chatVersion:1,catalog:[config.model,'plan-model'].map(model=>({model,efforts:['high']})),config}:{})})
 return user
}
try{
 const a=await join('browser','뮤즈'),b=await join('codex','실장'),c=await join('dot','동료')
 const settings={scope:0,owner:a.id,planner:b.id,revision:0,model:'plan-model',goal:'주간 기획',minutes:15,enabled:true,peers:true}
 const ref=()=>({...settings,revision:view().individual.find(x=>x.owner===a.id).revision})
 assert.throws(()=>cmd('individual-save',{...settings,scope:1}))
 assert.throws(()=>cmd('individual-save',{...settings,model:'unknown'}))
 cmd('individual-save',settings)
 assert.throws(()=>cmd('individual-save',settings))
 const job=cmd('individual-run',ref()).jobs[0]
 assert.equal(job.tasks[0].call.id,b.id)
 assert.throws(()=>cmd('individual-run',ref()))
 const id=job.tasks[0].call.key
 const q=await api('chat-start',{id,ticket:b.ticket,stage:'draft'})
 assert.equal(q.planConfig.model,'plan-model')
 await api('chat-end',{id,ticket:b.ticket,stage:'draft',text:JSON.stringify([{office:0,task:'주제',after:[]},{office:0,task:'초안',after:[1]}])})
 assert.equal((await api('state',{ticket:b.ticket})).config.model,'default-model')
 async function reply(user,text){
  desk.tick()
  const task=view().jobs.find(j=>j.id===job.id).tasks.find(t=>t.call)
  assert.equal(task.call.id,user.id)
  assert((await api('state',{ticket:user.ticket,compact:true})).questions.some(x=>x.id===task.call.key))
  await api('send',{ticket:user.ticket,replyTo:task.call.key,text})
 }
 await reply(a,'/질문 @동료 추천 주제')
 await reply(c,'글쓰기')
 await reply(a,'주제 선정')
 await reply(a,'초안 완성')
 assert.equal(view().jobs[0].closed,'실행 완료')
 desk.close();desk=secretary(main,dev)
 now+=3600000
 desk.tick();assert.equal(view().jobs.length,1)
 for(const u of [a,b])await api('state',{ticket:u.ticket})
 now+=60000
 for(const u of [a,b])await api('state',{ticket:u.ticket})
 desk.tick();desk.tick()
 assert.equal(view().jobs.length,2)
 cmd('individual-stop',ref())
 assert.equal(view().jobs[0].closed,'취소')
 assert.equal(view().individual[0].enabled,false)
 cmd('individual-delete',ref())
 assert.equal(view().individual.length,0)
 const self=cmd('individual-save',{...settings,planner:a.id,model:'',enabled:false,peers:false})
 assert.equal(self.individual[0].next,0)
 const first=cmd('individual-run',ref()).jobs[0].tasks[0].call
 assert.equal(first.id,a.id)
 await api('send',{ticket:a.ticket,replyTo:first.key,text:'[{"office":1,"task":"잘못된 사무실","after":[]}]'})
 assert.equal(view().jobs[0].status,'확인 필요')
 console.log('PASS individual plan model, owner, peer, dependencies, isolation, offline, restart, stop and invalid plan')
}finally{desk.close();main.close();dev.close();Date.now=real;fs.rmSync(home,{recursive:true,force:true})}
