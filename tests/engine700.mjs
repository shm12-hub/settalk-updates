import assert from 'node:assert/strict'
import {requiresReview,reserve,sessionKey} from '../desktop/app/execution-budget.mjs'
const j={id:'a',budget:{spent:0,estimated:0,measured:0,unknown:0,limit:30},calls:1,limit:6,review:true}
const a={id:'user',config:{model:'1'}}
assert.notEqual(sessionKey(j,a,false),sessionKey(j,a,true))
assert.notEqual(sessionKey(j,a,false),sessionKey({...j,id:'b'},a,false))
assert(requiresReview(['auth.js']))
assert(requiresReview(['a','b','c','d']))
const settle=reserve(j,'abc',false)
settle('x',{input_tokens:20,output_tokens:4})
settle('x')
assert.equal(j.budget.spent,24)
assert.throws(()=>reserve(j,'x'.repeat(24),false))
j.calls=6
assert.throws(()=>reserve(j,'x',false))
reserve(j,'abc',true)('123')
assert.equal(j.budget.estimated,2)
console.log('PASS project budget, review reserve, session binding')

import {controller} from '../desktop/app/project.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'owner-'))
try{
 const root=path.join(tmp,'src');fs.mkdirSync(root)
 fs.writeFileSync(path.join(root,'a.js'),'const a=1')
 const people=['owner','qa'].map(id=>({id,name:id,role:id,provider:'codex',config:{model:id,effort:'low'}}))
 const calls=[]
 const api=controller(tmp,async()=>people,async(person,msg,_,hooks)=>{
  calls.push(person.id)
  hooks.onUsage({input_tokens:10,output_tokens:2})
  return JSON.stringify(person.id==='owner'?{files:[{path:'a.js',content:'const a=2'}]}:{pass:true,reason:'a.js verified',redo:[]})
 })
 await api({op:'start',single:true,ids:['owner','qa'],names:['a.js'],root,review:true,goal:'update',consent:true,previous:'',limit:6})
 let job
 for(let i=0;i<200;i++){
  job=(await api({op:'status'})).job
  if(job.status!=='실행 중')break
  await wait(30)
 }
 assert.equal(job.status,'승인 대기',JSON.stringify(job.events))
 assert.deepEqual(calls,['owner','qa'])
 assert.equal(job.budget.measured,24)
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=1')
 console.log('PASS one owner, one independent reviewer, two metered calls, unchanged original')
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
