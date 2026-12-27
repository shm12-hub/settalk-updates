import os from "node:os"
import path from "node:path"
import {secretary} from './secretary.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"desk-check-"))
const staff=['a','b','c'].map((name,i)=>({name,id:name,provider:i?'agy':'codex',kind:'guest',config:{model:name},role:'작성',chatVersion:1,last:Date.now()}))
const env={dir,DB:{},readOffice:()=>({team:staff})}
let desk=secretary(env)
const exec=d=>desk.command(d)
const post=options=>exec({op:'submit',goal:'테스트',id:crypto.randomUUID(),scope:0,cap:2,...options}).jobs[0]
const handle=(op,who,c,more)=>env.DB.officeDesk.handle(who,op,{id:c.key,stage:'draft',...more})
const get=id=>exec({op:'view'}).jobs.find(j=>j.id===id)
const act=(op,j,more)=>exec({op,id:j.id,rev:j.rev,...more})
const restart=()=>{desk.close();desk=secretary(env)}
let j
function turn(stage,text,index=0){
 desk.tick();j=get(j.id)
 const c=j.tasks[index].call
 assert.equal(c?.stage,stage,JSON.stringify(j.tasks[index]).slice(-450))
 const who=staff.find(a=>a.id===c.id)
 const q=handle('chat-start',who,c)
 if(stage==='검토'){
  assert.equal(q.role,'독립 검수')
  assert(!/HIDDEN|OLD_REASON|선행 결과 \d/.test(q.text.replace(j.tasks[index].result,"")))
  assert(!j.tasks[index].authors.includes(who.id))
 }
 handle('chat-end',who,c,{text});j=get(j.id)
 return q.text
}
try{
 exec({op:'prefs',chief:'a',memo:'HIDDEN_memo'})
 j=post({assist:true,strict:true,cap:12,criteria:'반드시 근거 포함',format:'json',must:'증거'})
 turn('동료 질문','HIDDEN_peer')
 assert.match(turn('작성','broken'),/HIDDEN_peer/)
 assert.match(turn('수정','{}'),/JSON 객체 형식 오류/)
 assert.match(turn('수정','{"증거":1}'),/필수 문구 누락/)
 assert.match(turn('검토','반려\nOLD_REASON'),/반드시 근거 포함/)
 restart()
 assert.match(turn('수정','{"증거":2}'),/OLD_REASON/)
 turn('검토','반려\n재검토 필요')
 desk.tick();j=get(j.id);assert(j.tasks[0].escalated);assert.equal(j.tasks[0].rounds,3)
 assert.throws(()=>act('accept',j));assert.throws(()=>act('retry',j,{index:0}))
 act('revise',j,{index:0,text:'최종 근거 정리'})
 turn('수정','{"증거":3}')
 turn('검토','통과\n근거 3 확인')
 act('accept',j);restart()
 assert.deepEqual(exec({op:'view'}).people[0].staff[0].record,{approved:1,first:0})
 console.log('PASS peer support, isolated review, structured checks, 3-rework stop, user override, quality history')
 j=post({cap:8,merge:true,plan:true,strict:true,criteria:'종합 요약',must:'종합'})
 turn('계획','[{"office":0,"task":"자료","after":[]},{"office":0,"task":"분석","after":[1]}]')
 turn('작성','HIDDEN_1');turn('검토','통과\n자료 있음')
 assert.match(turn('작성','HIDDEN_2',1),/HIDDEN_1/)
 turn('검토','통과\n분석 확인',1)
 const q=turn('작성','종합 요약 완료',2)
 assert(q.includes('HIDDEN_1')&&q.includes('HIDDEN_2'))
 turn('검토','통과\n종합 확인',2);assert.equal(j.used,7);act('accept',j)
 console.log('PASS plan, reviewed dependencies, chief synthesis, blind final review')
 j=post({cap:2,review:true,assist:true})
 turn('작성','완료');turn('검토','통과\n반려\n모순')
 assert(j.tasks[0].problem);assert.throws(()=>act('accept',j));act('cancel',j)
 for(const a of staff)a.config.model='same'
 j=post({strict:true});turn('작성','초안');desk.tick();j=get(j.id)
 assert(!j.tasks[0].call&&j.tasks[0].wait.includes('다른 모델'))
 assert.throws(()=>act('assign',j,{index:0,person:'c'}));act('cancel',j)
 console.log('PASS budget protection, conflicting verdict, strict model gate')
 const real=Date.now
 let clock=real()
 Date.now=()=>clock
 try{
  for(const received of [false,true]){
   staff.forEach(a=>a.last=clock)
   j=post({cap:8});desk.tick()
   const first=get(j.id).tasks[0].call
   const worker=staff.find(a=>a.id===first.id)
   if(received)handle('received',worker,first,{ids:[first.key]})
   clock+=91000
   staff.forEach(a=>{if(!received||a!==worker)a.last=clock})
   desk.tick()
   const task=get(j.id).tasks[0]
   if(received){assert(!task.call);assert.match(task.problem,/수신 후/)}
   else{
    assert(task.call&&task.call.id!==first.id)
    assert.throws(()=>handle('chat-start',worker,first))
   }
   act('cancel',get(j.id))
  }
 }finally{Date.now=real}
 console.log('PASS unreceived assignment handoff, late start refusal, received work held')
}finally{desk.close();fs.rmSync(dir,{recursive:true,force:true})}
