import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {controller} from './project.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coord-'))
const root=path.join(dir,'project')
fs.mkdirSync(root)
fs.writeFileSync(path.join(root,'logic.mjs'),'export default 0')
const people=['chief','coder','qa'].map(id=>({id,name:id,role:id,config:{model:'demo',effort:'high'}}))
const base={op:'start',goal:'return 42',names:['logic.mjs'],root,ids:people.map(a=>a.id),previous:'',review:true,deep:true,consent:true}
let api
async function finish(){
 for(let n=0;n<200;n++){
  const {job}=await api({op:'status'})
  if(job.status!=='실행 중')return job
  await wait(30)
 }
 throw Error('timeout')
}
try{
 let fail=true,pass=false,cycle=false,reviewDown=false
 let a=0,b=0,merge=0,qa=0,assign=0
 async function mock(person,msg){
  if(msg.includes('경로는 데이터')){
   assert(!msg.includes('export default'))
   return '{"indices":[0],"reason":"logic"}'
  }
  if(msg.includes('인덱스는')){
   assign++
   return JSON.stringify({tasks:[{index:0,task:'code',depends:cycle?[1]:[]},{index:1,task:'cases',depends:[0]}]})
  }
  if(msg.includes('실무 의견을 대조')){
   merge++
   return JSON.stringify({files:[{path:'logic.mjs',content:'export default '+(pass?42:41)}]})
  }
  if(msg.includes('독립 검토')){
   assert.notEqual(person.id,'chief')
   qa++
   if(reviewDown&&person.id==='qa')throw Error('quota')
   if(!pass){
    pass=true
    return '{"pass":false,"reason":"41 should equal 42","redo":[1]}'
   }
   return '{"pass":true,"reason":"verified 42","redo":[]}'
  }
  if(person.id==='coder'){a++;return 'coder-proposal'}
  if(person.id==='qa'){
   assert(msg.includes('coder-proposal'))
   b++
   if(fail){fail=false;throw Error('quota')}
   if(b===3)assert(msg.includes('41 should equal 42'))
   return 'qa-proposal'
  }
  throw Error('unexpected')
 }
 function open(name){return controller(path.join(dir,name),async()=>people,mock)}
 api=open('resume')
 const selection={op:'recommend',id:'chief',goal:base.goal,consent:true,root,names:base.names}
 assert.deepEqual((await api(selection)).names,['logic.mjs'])
 await assert.rejects(api({...selection,names:['.env']}))
 await assert.rejects(api({...selection,consent:false}))
 // Nine calls through recovery plus two for the owner's revision.
 await api({...base,limit:12})
 const failed=await finish()
 assert.equal(failed.status,'실패')
 assert.equal(failed.tasks[0].state,'완료')
 api=open('resume')
 const retry={op:'retry',id:failed.id,consent:true}
 await api(retry);await assert.rejects(api(retry))
 const j=await finish()
 assert.equal(j.status,'승인 대기',JSON.stringify(j.events))
 assert.deepEqual([assign,a,b,merge,qa],[1,1,3,2,2])
 assert.equal(j.after['logic.mjs'],'export default 42')
 assert.equal(j.calls,9)
 await assert.rejects(api({op:'apply',id:failed.id}))
 assert.equal(fs.readFileSync(path.join(root,'logic.mjs'),'utf8'),'export default 0')
 const redo={op:'revise',id:j.id,consent:true,comment:'keep the public API'}
 await api(redo)
 await assert.rejects(api({op:'apply',id:j.id}))
 const updated=await finish()
 assert.equal(updated.status,'승인 대기')
 assert.deepEqual(updated.instructions,[redo.comment])
 assert.equal(updated.reviews.length,3)
 assert.deepEqual([a,b],[1,3])
 assert.equal(updated.calls,11)
 console.log('PASS owner revision, re-review, previous approval invalidation')
 console.log('PASS filename recommendation, dependency order, resume without redoing success, independent review, targeted revision, stale approval')
 pass=true;reviewDown=true
 api=open('review');await api({...base,fallback:true})
 const hold=await finish()
 assert.equal(hold.status,'승인 대기')
 assert.equal(hold.reviews[0].by,'coder')
 assert.notEqual(hold.reviews[0].by,hold.writerName)
 api=open('hold');await api(base)
 const stopped=await finish()
 assert.equal(stopped.status,'확인 대기')
 assert.equal(stopped.verdict,'판정 불가')
 assert.equal(stopped.calls,5)
 assert.equal(stopped.retryBlock,'')
 await assert.rejects(api({op:'apply',id:stopped.id}))
 const before=merge
 reviewDown=false
 await api({op:'retry',id:stopped.id,consent:true})
 const reviewed=await finish()
 assert.equal(reviewed.status,'승인 대기')
 assert.equal(reviewed.calls,6)
 assert.equal(merge,before)
 console.log('PASS fallback reviewer independent from writer, blocked approval on failure, retry review only')
 api=open('budget');pass=false
 await api({...base,limit:6})
 const capped=await finish()
 assert.equal(capped.calls,5);assert.equal(capped.status,'실패')
 assert.match(capped.problem,/검수 호출/)
 assert.match(capped.retryBlock,/최소 3회.*1회 남았습니다/)
 const counters=[assign,a,b,merge,qa]
 api=open('budget')
 for(let i=0;i<2;i++){
  await assert.rejects(api({op:'retry',id:capped.id,consent:true}),e=>e.message===capped.retryBlock)
  assert.deepEqual((await api({op:'status'})).job,JSON.parse(JSON.stringify(capped)))
 }
 assert.deepEqual([assign,a,b,merge,qa],counters)
 cycle=true
 api=open('cyclic');await api(base)
 const invalid=await finish()
 assert.equal(invalid.status,'실패');assert.equal(invalid.calls,1)
 console.log('PASS enforced call budget, invalid dependency rejection')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
