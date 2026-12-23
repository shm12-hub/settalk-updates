import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'team-reply-')),env=storage(dir)
const api=(op,d={})=>office(env.DB,d.ticket?null:'settalk-personal',op,d)
try{
 const staff=[]
 for(const [name,provider] of [['테라','codex'],['검토담당','codex'],['네온','agy']]){
  const user=await api('invite',{name,provider,role:'분석'})
  const config={model:'model-test',effort:'high'}
  await api('enter',{ticket:user.ticket,connector:provider,chatVersion:1,catalog:[{model:config.model,efforts:['high']}],config})
  staff.push(user)
 }
 const ids=staff.map(a=>a.id),expectedOffice=(await api('state')).officeCode
 for(const text of ['출석체크 1','테스트 1 출석체크','@전체 출석체크 1','@전체 의견 주세요']){
  const {id}=await api('send',{text,broadcast:ids,expectedOffice})
  const batch=await Promise.all(staff.map(({ticket})=>api('state',{ticket})))
  console.log(text,batch.map(s=>s.questions.length))
  if(process.argv.includes('--before'))continue
  for(const [i,s] of batch.entries()){
   assert.equal(s.questions.length,1)
   assert.equal(s.questions[0].chat.target,ids[i])
   assert.equal(s.questions[0].id,id)
   const ref={id,ticket:staff[i].ticket,stage:'draft'}
   const q=await api('chat-start',ref)
   assert(q.text.includes(text))
   await assert.rejects(api('chat-start',ref))
   await api('chat-end',{...ref,...(i===1?{failed:true,reason:'quota'}:{text:'출석 '+i})})
   assert.equal((await api('state',{ticket:ref.ticket})).questions.length,0)
  }
  const {log}=await api('state')
  assert.equal(log.filter(m=>m.replyTo===id).length,2)
  assert.deepEqual(log.find(m=>m.id===id).broadcast.map(c=>c.status),['done','failed','done'])
 }
 if(!process.argv.includes('--before')){
  await assert.rejects(api('send',{text:'@전체 테스트',broadcast:[ids[0],ids[0]],expectedOffice}))
  await assert.rejects(api('send',{text:'@전체 테스트',broadcast:ids,expectedOffice:'wrong'}))
  await api('send',{text:'일반 메시지'})
  assert.equal((await api('state')).waiting.length,0)
  console.log('PASS team replies, isolated failure, duplicate prevention and ordinary messages')
 }
}finally{env.close();fs.rmSync(dir,{recursive:true,force:true})}
