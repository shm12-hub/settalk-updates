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
 let mem=cmd('memory-view',m(b.id))
 mem=cmd('memory-pin',{...m(b.id),key:mem.entries[0].key,revision:mem.revision})
 assert(mem.entries[0].pinned)
 assert.equal(mem.entries.length,1)
 assert.throws(()=>cmd('memory-clear',{...m(b.id),revision:0}))
 const rule=cmd('individual-save',{...m(b.id),revision:0,planner:b.id,model:'',goal:'개발 일정',minutes:15,enabled:false}).individual[0]
 const usage=cmd('view').usage
 assert(usage.used>0&&usage.rows.reduce((n,r)=>n+r.count,0)===usage.used)
 cmd('daily-limit',{limit:usage.used,previous:0})
 const run=cmd('individual-run',rule).jobs[0]
 assert(!run.tasks[0].call&&run.tasks[0].wait.includes('한도'))
 desk.close();desk=secretary(main,dev);desk.tick()
 assert.equal(cmd('view').usage.limit,usage.used)
 assert(!get(run.id).tasks[0].call)
 assert.throws(()=>cmd('daily-limit',{limit:0,previous:0}))
 cmd('model-limit',{model:'demo',limit:usage.used,previous:0})
 cmd('daily-limit',{limit:0,previous:usage.used})
 desk.tick()
 assert.match(get(run.id).tasks[0].wait,/demo 하루 한도/)
 assert.throws(()=>cmd('model-limit',{model:'demo',limit:0,previous:0}))
 cmd('model-limit',{model:'demo',limit:0,previous:usage.used})
 console.log('PASS shared model cap, stale edit and release')
 desk.tick()
 const key=get(run.id).tasks[0].call.key
 console.log('PASS budget wait, restart, concurrent edit, resume and memory pin')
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
 const beat=async()=>{for(const u of [a,b])await api('state',{ticket:u.ticket})}
 await beat()
 // A completed parent may not invalidate a running or unconfirmed child.
 const parent=crypto.randomUUID()
 cmd('brief',{...brief,id:parent,keys:['new']})
 await beat()
 desk.tick()
 await complete(a,parent,'두 번째 제안')
 const req={...follow,parent,rev:get(parent).rev,goal:'재배정 확인',id:crypto.randomUUID(),review:false}
 cmd('coordinate',req)
 for(const op of ['revise','cancel'])assert.throws(()=>cmd(op,{id:parent,rev:get(parent).rev,index:0,text:'새 제안'}),/후속/)
 await complete(b,req.id,'재배정 결과')
 assert.throws(()=>cmd('revise',{id:parent,rev:get(parent).rev,index:0,text:'변경'}),/후속/)
 cmd('accept',{id:req.id,rev:get(req.id).rev})
 const repeat={...req,goal:' 재배정   확인 ',id:crypto.randomUUID()}
 assert.throws(()=>cmd('coordinate',repeat),/재실행/)
 const checkRepeat=cmd('repeat-check',repeat)
 assert.equal(checkRepeat.repeatId,req.id)
 cmd('coordinate',{...repeat,repeatId:checkRepeat.repeatId})
 assert.equal(get(repeat.id).parent,parent)
 cmd('cancel',{id:repeat.id,rev:get(repeat.id).rev})
 console.log('PASS source lock through confirmation and explicit repeat after completion')
 const settings=()=>cmd('view').individual.find(r=>r.owner===b.id)
 const config={...m(b.id),planner:b.id,model:'',goal:'예약 검증',minutes:15,enabled:true}
 cmd('individual-save',{...config,revision:settings().revision})
 const old=settings()
 now+=900001;await beat();desk.tick()
 const scheduled=get(settings().lastJob)
 const running=settings()
 cmd('cancel',{id:scheduled.id,rev:scheduled.rev})
 for(const r of [old,running])assert.throws(()=>cmd('individual-save',{...config,revision:r.revision}),/설정이 바뀌/)
 assert.equal(settings().enabled,false)
 cmd('individual-save',{...config,revision:settings().revision})
 now+=900001;await beat();desk.tick()
 const scheduledId=settings().lastJob
 await api('chat-start',ref(b,get(scheduledId).tasks[0].call.key))
 now+=191000;desk.tick()
 assert.equal(settings().hold,true)
 assert.equal(settings().next,0)
 assert.match(settings().issue,/시간 초과/)
 desk.close();desk=secretary(main,dev)
 now+=900001;await beat();desk.tick()
 assert.equal(settings().lastJob,scheduledId)
 assert.match(settings().issue,/시간 초과/)
 const skip={id:scheduledId,rev:get(scheduledId).rev}
 cmd('skip-run',skip)
 assert.throws(()=>cmd('skip-run',skip))
 assert.equal(settings().next,now+900000)
 now+=900001;await beat();desk.tick()
 const replacement=settings().lastJob
 assert.notEqual(replacement,scheduledId)
 assert.equal(get(scheduledId).closed,'회차 건너뜀')
 assert.throws(()=>cmd('skip-run',{id:replacement,rev:get(replacement).rev}))
 await complete(b,replacement,'잘못된 계획')
 assert(settings().hold)
 cmd('retry',{id:replacement,rev:get(replacement).rev,index:0})
 assert(!settings().hold&&settings().next>now)
 console.log('PASS stale saves rejected, hold through restart, skip one run, resume using retry')
 const before=cmd('memory-view',m(a.id))
 assert.throws(()=>cmd('memory-batch',{scope,edits:[{owner:a.id,revision:before.revision,note:'일괄'},{owner:b.id,revision:-1}]}))
 assert.equal(cmd('memory-view',m(a.id)).note,before.note)
 const saved=cmd('memory-batch',{scope,edits:[{owner:a.id,revision:before.revision,note:'기억 일괄 저장',enabled:true}]})
 assert.equal(saved.saved[0].revision,before.revision+1)
 assert.equal(cmd('memory-view',m(a.id)).note,'기억 일괄 저장')
 console.log('PASS atomic memory batch and stale memory conflict rollback')
}finally{
 Date.now=real;desk.close();main.close();dev.close();fs.rmSync(dir,{recursive:true,force:true})
}
