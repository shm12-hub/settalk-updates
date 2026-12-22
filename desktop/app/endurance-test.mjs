import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {secretary} from './secretary.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-run-'))
const now=Date.now
let clock=now(),calls=0
Date.now=()=>clock
const team=['writer','peer','review'].map((id,i)=>({id,name:id,kind:'guest',provider:i?'agy':'codex',chatVersion:1,config:{model:id},role:i===2?'검수':'작성',get last(){return clock}}))
const env={dir,DB:{},readOffice:()=>({team})}
let desk=secretary(env)
const seen=new Set()
const heap=[]
const count=Number(process.env.SETTALK_TEST_JOBS||24)
try{
 for(let i=0;i<count;i++){
  const id=crypto.randomUUID()
  let job=desk.command({op:'submit',id,goal:'작성',strict:true,assist:true,cap:8,scope:0}).jobs[0]
  let rejects=0
  for(let step=0;step<12&&job.status!=='결과 확인';step++){
   clock+=2000
   if(i%12===0&&step===1){desk.close();desk=secretary(env)}
   desk.tick()
   const t=desk.command({op:'view'}).jobs[0].tasks[0],c=t.call
   assert(c);assert(!seen.has(c.key));seen.add(c.key);calls++
   const actor=team.find(a=>a.id===c.id)
   const handle=(op,d)=>env.DB.officeDesk.handle(actor,op,{id:c.key,stage:'draft',...d})
   const q=handle('chat-start')
   if(c.stage==='검토'){
    assert(!q.text.includes('private-peer'));assert(!t.authors.includes(actor.id))
   }
   const text=c.stage==='검토'?(i%3===0&&!rejects++?'반려\n요약 보완':'통과\n근거 확인'):c.stage==='동료 질문'?'private-peer':'완성본'
   handle('chat-end',{text})
   if(i%10===0)assert.throws(()=>handle('chat-end',{text}))
   job=desk.command({op:'view'}).jobs[0]
  }
  assert.equal(job.status,'결과 확인')
  assert.equal(job.used,i%3===0?5:3)
  desk.command({op:'accept',id,rev:job.rev})
  assert.equal(desk.summary().count,0)
  clock+=3600000-job.used*2000
  if((i+1)%24===0){global.gc?.();heap.push(Math.round(process.memoryUsage().heapUsed/1024))}
 }
 console.log('PASS simulated hours',count,'mock calls',calls,'heap KiB',heap)
}finally{Date.now=now;desk.close();fs.rmSync(dir,{recursive:true,force:true})}
