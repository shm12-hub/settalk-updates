import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
import {secretary} from '../desktop/app/secretary.mjs'

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'coordinator-')),main=storage(dir),dev=storage(path.join(dir,'dev'),'settalk-development')
const real=Date.now
let now=real(),desk=secretary(main,dev)
Date.now=()=>now
const api=(op,d)=>office(main.DB,d.ticket?null:'settalk-personal',op,d)
const cmd=(op,d={})=>desk.command({...d,op})
const get=id=>cmd('view').jobs.find(j=>j.id===id)
const ref=(user,key)=>({ticket:user.ticket,id:key,stage:'draft'})
async function join(name){
 const user=await api('invite',{name,provider:'codex',role:name})
 await api('enter',{ticket:user.ticket,connector:'codex',chatVersion:1,catalog:[{model:'demo',efforts:['high']}],config:{model:'demo',effort:'high'}})
 return user
}
async function complete(user,id,text){
 desk.tick()
 const key=get(id).tasks.find(t=>t.call).call.key
 const prompt=await api('chat-start',ref(user,key))
 await api('chat-end',{...ref(user,key),text})
 return prompt.text
}
try{
 const a=await join('비서실장'),b=await join('개발')
 const id=crypto.randomUUID(),scope=0
 const m=owner=>({scope,owner})
 for(const u of [a,b])cmd('memory-edit',{...m(u.id),revision:0,note:'기억'+u.id,enabled:true})
 const brief={id,scope,expectedChief:a.id,keys:['sample'],sourceText:'일정 충돌 보고',title:'개발 일정'}
 cmd('brief',brief);cmd('brief',brief)
 assert.equal(cmd('view').jobs.length,1)
 const prompt=await complete(a,id,'우선순위 1 · 개발 담당자 일정 검증')
 assert(prompt.includes('일정 충돌 보고')&&!prompt.includes('기억'+a.id))
 const follow={parent:id,rev:get(id).rev,id:crypto.randomUUID(),scope,person:b.id,goal:'개발 일정 검증',review:true,high:true}
 cmd('coordinate',follow)
 assert.throws(()=>cmd('coordinate',{...follow,id:crypto.randomUUID()}))
 const body=await complete(b,follow.id,'최종시안 수요일')
 assert(body.includes('우선순위 1')&&body.includes('기억'+b.id)&&!body.includes('기억'+a.id))
 const review=await complete(a,follow.id,'통과\n기준 충족')
 assert(!review.includes('기억'+a.id)&&!review.includes('기억'+b.id)&&review.includes('최종시안'))
 cmd('accept',{id:follow.id,rev:get(follow.id).rev})
 assert(!JSON.stringify(cmd('view')).includes('기억'+a.id))
 assert.throws(()=>cmd('memory-view',{...m(b.id),scope:1}))
 assert.equal(cmd('memory-view',m(a.id)).entries.length,0)
 console.log('PASS chief analysis, linked delegation, duplicate rejection and independent review isolation')
 desk.close();desk=secretary(main,dev)
 const mem=cmd('memory-view',m(b.id))
 assert.equal(mem.entries.length,1)
 assert.throws(()=>cmd('memory-clear',{...m(b.id),revision:0}))
 const rule=cmd('individual-save',{...m(b.id),revision:0,planner:b.id,model:'',goal:'개발 일정',minutes:15,enabled:false}).individual[0]
 const run=cmd('individual-run',rule).jobs[0],key=run.tasks[0].call.key
 now+=91000;desk.tick()
 assert.equal(get(run.id).tasks[0].recoveries,1)
 desk.close();desk=secretary(main,dev)
 await api('state',{ticket:b.ticket});desk.tick()
 assert(!get(run.id).tasks[0].call)
 now+=30001;desk.tick()
 assert.notEqual(get(run.id).tasks[0].call.key,key)
 await assert.rejects(api('chat-start',ref(b,key)))
 const plan=await complete(b,run.id,'[{"office":0,"task":"개발 일정","after":[]},{"office":0,"task":"확인","after":[1]}]')
 assert(plan.includes('최종시안 수요일'))
 cmd('memory-clear',{...m(b.id),revision:mem.revision})
 const after=await complete(b,run.id,'첫 번째 작업 완료')
 assert(!after.includes('최종시안 수요일')&&!after.includes('기억'+b.id))
 desk.tick()
 const last=get(run.id).tasks[1].call.key
 await api('chat-start',ref(b,last))
 now+=191000;desk.tick()
 assert.match(get(run.id).tasks[1].problem,/시간 초과/)
 now+=300000;await api('state',{ticket:b.ticket});desk.tick()
 assert(!get(run.id).tasks[1].call)
 cmd('retry',{id:run.id,index:1,rev:get(run.id).rev})
 await assert.rejects(api('chat-end',{...ref(b,last),text:'지연 응답'}))
 await complete(b,run.id,'최종 완료')
 assert.equal(get(run.id).tasks[0].attempts,1)
 assert.equal(get(run.id).closed,'실행 완료')
 assert.equal(cmd('memory-view',m(b.id)).entries.length,0)
 console.log('PASS durable experience, clear, reconnect after restart, uncertain call hold and stage-only resume')
}finally{
 Date.now=real;desk.close();main.close();dev.close();fs.rmSync(dir,{recursive:true,force:true})
}
