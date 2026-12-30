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
j.calls=5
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

j.calls=6
assert.throws(()=>reserve(j,'x',true),/호출 한도/)
const team=['owner','qa'].map(id=>({id,name:id,role:id,provider:'codex',config:{model:id,effort:'low'}}))
const draft=JSON.stringify({files:[{path:'a.js',content:'const a=2'}]})
const pass=JSON.stringify({pass:true,reason:'a.js 변경 확인'})
async function scenario(test){
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'engine7-'))
 const root=path.join(home,'src'),file=path.join(home,'project-last.json')
 fs.mkdirSync(root)
 fs.writeFileSync(path.join(root,'a.js'),'const a=1')
 fs.writeFileSync(path.join(root,'a.test.js'),'// REF_ONLY')
 const calls=[]
 let api
 const load=(ask,options={})=>api=controller(home,async()=>team,async(p,msg,_,hooks)=>{
  calls.push(p.id)
  if(p.id==='qa')assert(!msg.includes('REF_ONLY'))
  return ask(p,msg,hooks)
 },{strictRevision:true,...options})
 const read=()=>JSON.parse(fs.readFileSync(file))
 const done=async()=>{
  for(let i=0;i<300;i++){
   const state=read()
   if(state.status!=='실행 중')return state
   await wait(15)
  }
  assert.fail('timeout')
 }
 const start=(opts={})=>api({op:'start',single:true,root,goal:'update',consent:true,ids:['owner','qa'],names:['a.js','a.test.js'],review:true,previous:'',...opts})
 const act=(op,state,opts={})=>api({op,id:state.id,expectedRevision:state.revision,artifact:state.approvedVersion,consent:true,...opts})
 try{await test({load,read,done,start,act,calls,root,file})}finally{fs.rmSync(home,{recursive:true,force:true})}
}
await scenario(async({load,done,start,act,calls,root})=>{
 load(p=>p.id==='owner'?draft:'bad verdict')
 await start()
 const bad=await done()
 assert.equal(bad.verdict,'판정 불가')
 assert.equal(bad.status,'확인 대기')
 load(()=>pass)
 await act('retry',bad)
 const good=await done()
 assert.deepEqual(calls,['owner','qa','qa'])
 assert.equal(good.status,'승인 대기')
 await assert.rejects(act('apply',good,{expectedRevision:good.revision-1}),/다른 창/)
 await assert.rejects(act('apply',good,{artifact:'stale'}),/검토한/)
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=1')
 await act('apply',good)
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=2')
 await assert.rejects(act('apply',good))
})
await scenario(async({load,done,start,act,calls,file})=>{
 load(p=>p.id==='owner'?draft:pass)
 await start()
 const state=await done()
 Object.assign(state,{status:'실행 중',checked:false,reviewedHash:null,approvedVersion:null,reviews:[],rounds:[]})
 state.budget.pending=1
 fs.writeFileSync(file,JSON.stringify(state))
 load(()=>pass)
 const stopped=await done()
 assert.equal(stopped.status,'확인 대기')
 assert.equal(stopped.budget.unknown,1)
 assert.equal(calls.length,2)
 await act('retry',stopped)
 const next=await done()
 assert.equal(next.status,'승인 대기')
 assert.deepEqual(calls,['owner','qa','qa'])
 next.after['a.js']='const a=3'
 fs.writeFileSync(file,JSON.stringify(next))
 load(()=>pass)
 await assert.rejects(act('recheck',next),/변경/)
 await assert.rejects(act('apply',next),/변경/)
})
await scenario(async({load,read,start,act,calls})=>{
 const begin=Promise.withResolvers(),late=Promise.withResolvers()
 let stopped
 load((p,msg,hooks)=>{
  hooks.signal.addEventListener('abort',()=>{stopped=read().status})
  begin.resolve()
  return late.promise
 })
 await start()
 await begin.promise
 await act('cancel',read())
 late.resolve(draft)
 await wait(30)
 assert.equal(stopped,'취소')
 assert.equal(read().status,'취소')
 assert(!read().after)
 load(()=>draft)
 await assert.rejects(act('retry',read()))
 assert.deepEqual(calls,['owner'])
})
await scenario(async({load,start,done,calls})=>{
 load(()=>draft)
 await start({policy:'plan',tokenLimit:1})
 const state=await done()
 assert.equal(state.status,'실패')
 assert.match(state.problem,/토큰/)
 assert.equal(calls.length,0)
 assert.equal(state.calls,0)
})
await scenario(async({load,start,done,calls,act})=>{
 load(p=>p.id==='owner'?draft:JSON.stringify({pass:false,reason:'그냥 다시'}))
 await start()
 let state=await done()
 for(let i=2;i<6;i++){
  assert.equal(state.status,'확인 대기')
  await act('retry',state)
  state=await done()
 }
 await assert.rejects(act('retry',state),/한도/)
 assert.equal(calls.length,6)
 assert.equal(calls.filter(id=>id==='owner').length,1)
})
console.log('PASS review-only retry, cold restart, approval binding, cancellation, plan and review budgets')

import {execFileSync} from 'node:child_process'
import {runCopy,verifiedRuntime} from '../desktop/app/native-runner.mjs'
const person={...team[0],accountId:'synthetic'}
const identity={os:process.platform,release:os.release(),provider:person.provider,model:person.config.model,account:person.accountId,cli:'synthetic',binary:'test',policy:'isolated-v1'}
const host={identity:()=>identity,evidence:()=>({...identity,fresh:true,resume:true,usage:true,stopTree:true,denyOutsideRead:true,denyOutsideWrite:true,denyNetwork:true,denyShell:true,tools:true}),run:async()=>{}}
assert(!verifiedRuntime(null,person))
assert(!verifiedRuntime({...host,evidence:()=>({...host.evidence(),denyShell:false})},person))
assert(!verifiedRuntime({...host,identity:()=>({...identity,cli:'changed'})},person))
const isolated=async action=>runCopy({host:{...host,run:async({cwd})=>{action(cwd);return {stopped:true}}},person,identity:verifiedRuntime(host,person),signal:new AbortController().signal,allowed:n=>/^[a-z]+\.js$/.test(n),job:{before:{'a.js':'original','b.js':'ref'},edit:['a.js']}})
await assert.rejects(isolated(dir=>fs.writeFileSync(path.join(dir,'.env'),'test')),/허용 외/)
await assert.rejects(isolated(dir=>fs.unlinkSync(path.join(dir,'a.js'))),/누락/)
await assert.rejects(isolated(dir=>{const file=path.join(dir,'b.js');fs.chmodSync(file,0o600);fs.writeFileSync(file,'changed')}),/허용 범위/)
if(process.platform!=='win32')await assert.rejects(isolated(dir=>{
 fs.unlinkSync(path.join(dir,'a.js'));fs.symlinkSync('b.js',path.join(dir,'a.js'))
}),/허용 외/)
await scenario(async({root,start,act,done,calls,load,read})=>{
 const git=(...args)=>execFileSync('git',['-c','user.name=fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',...args],{cwd:root,stdio:'pipe'})
 git('init','-q');git('add','.');git('commit','-qm','base')
 const original=team[0]
 team[0]=person
 try{
  let copyPath
  host.run=async({cwd,env,tools})=>{
   copyPath=cwd
   assert.deepEqual(env,{})
   assert.deepEqual(tools,['read','search','edit'])
   assert.deepEqual(fs.readdirSync(cwd).sort(),['a.js','a.test.js'])
   fs.writeFileSync(path.join(cwd,'a.js'),'const a=9')
   return {disconnected:true,stopped:true}
  }
  load((p,msg,h)=>h.isolated?h.isolated(msg,h.onUsage):pass,{host})
  await start({native:true,policy:'ask'})
  const paused=await done()
  assert.equal(paused.status,'확인 대기',paused.problem)
  assert.equal(paused.after['a.js'],'const a=9')
  assert.equal(fs.existsSync(copyPath),false)
  await act('retry',paused)
  const permitted=[]
  for(let i=0;i<300&&read().status==='실행 중';i++){
   const waiting=read(),cmd=waiting.pending?.[0]
   if(!cmd){await wait(10);continue}
   assert.match(cmd.name,/--check/)
   permitted.push(cmd.id)
   await act('permit',waiting,{nonce:cmd.id,choice:'once'})
  }
  assert.equal(new Set(permitted).size,2)
  const ready=await done()
  assert.equal(ready.status,'승인 대기',ready.problem)
  assert.deepEqual(calls,['owner','qa'])
  git('commit','--allow-empty','-qm','base moved')
  await assert.rejects(act('apply',ready),/Git 기준/)
  assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=1')
 }finally{team[0]=original}
})
console.log('PASS simulated host only: proof expiry, copy boundaries, disconnect and resume at validation, Git conflict')

await scenario(async({root,start,act,done,calls,load,read})=>{
 const git=(...args)=>execFileSync('git',['-c','user.name=fixture','-c','user.email=test@example.invalid','-c','commit.gpgsign=false',...args],{cwd:root,stdio:'pipe'})
 git('init','-q');git('add','.');git('commit','-qm','base')
 const original=team[0],threads=[]
 team[0]=person
 try{
  host.run=async({cwd,thread})=>{
   threads.push(thread)
   if(thread)throw Object.assign(Error('expired'),{code:'SESSION_REJECTED',beforeExecution:true})
   fs.writeFileSync(path.join(cwd,'a.js'),threads.length===1?'const a=':'const a=3')
   return {session:'session-test',stopped:true}
  }
  load((p,msg,h)=>h.isolated?h.isolated(msg,h.onUsage):pass,{host})
  await start({native:true,policy:'ask',deep:true})
  for(let i=0;i<400&&read().status==='실행 중';i++){
   const waiting=read(),cmd=waiting.pending?.[0]
   if(!cmd){await wait(10);continue}
   assert.match(cmd.name,/--check/)
   await act('permit',waiting,{nonce:cmd.id,choice:'once'})
  }
  const ready=await done()
  assert.equal(ready.status,'승인 대기',ready.problem)
  assert.deepEqual(threads,['','session-test',''])
  assert.equal(ready.calls,4)
  assert.deepEqual(calls,['owner','owner','owner','qa'])
  assert.equal(ready.after['a.js'],'const a=3')
 }finally{team[0]=original}
})
await scenario(async({root,start,load,done,calls})=>{
 fs.writeFileSync(path.join(root,'auth.js'),'const a=1')
 load(()=>draft)
 await assert.rejects(start({ids:['owner'],review:false,names:['auth.js']}),/검토 직원/)
 await start({native:true,review:false,ids:['owner']})
 const ready=await done()
 assert.equal(ready.execution,'limited-edit')
 assert.equal(ready.status,'승인 대기')
 assert.deepEqual(calls,['owner'])
})
console.log('PASS simulated session refusal, single metered fresh retry, mandatory reviewer and unverified fallback')

// A verified saved result doesn't need a paid call, even at the call ceiling.
await scenario(async({load,done,start,act,calls,file})=>{
 load(p=>p.id==='owner'?draft:pass)
 await start()
 const state=await done()
 const fake={...state,status:'실행 중',calls:state.limit,maxRounds:state.rounds.length,
  events:[...state.events.slice(0,-1),'7F 결재 대기'],approvedVersion:null}
 fs.writeFileSync(file,JSON.stringify(fake))
 const api=load(()=>{assert.fail('unexpected paid request')})
 const stopped=(await api({op:'status'})).job
 assert.equal(stopped.status,'중단됨')
 assert.equal(stopped.retryBlock,'')
 assert.equal(stopped.retryCalls,0)
 await act('retry',stopped)
 const finished=await done()
 assert.equal(finished.status,'승인 대기')
 assert.equal(finished.calls,state.limit)
 assert.equal(finished.rounds.length,state.rounds.length)
 assert.equal(calls.length,2)
 await act('apply',finished)
})
await scenario(async({load,done,start,calls,act})=>{
 const api=load(()=>draft,{preparePrompt:(_,prompt)=>'합'.repeat(15000)+prompt})
 await start({tokenLimit:3000})
 const state=await done()
 assert.equal(state.status,'실패')
 assert.match(state.problem,/예상 토큰 한도/)
 assert.equal(state.calls,0)
 assert.equal(calls.length,0)
 const stopped=(await api({op:'status'})).job
 assert.match(stopped.retryBlock,/예상 입력량/)
 await assert.rejects(act('retry',state),/예상 입력량/)
 assert.equal((await api({op:'status'})).job.id,state.id)
})
await scenario(async({load,read,start,act,calls,done})=>{
 const entered=Promise.withResolvers(),late=Promise.withResolvers()
 let stopped
 const old=load((p,msg,hooks)=>{
  hooks.signal.addEventListener('abort',()=>{stopped=read().status})
  entered.resolve();return late.promise
 })
 await start()
 await entered.promise
 old.close()
 assert.equal(stopped,'확인 대기')
 const paused=read()
 assert.equal(paused.budget.pending,0)
 assert.equal(paused.budget.unknown,1)
 const api=load(p=>p.id==='owner'?draft:pass)
 late.resolve(draft)
 await wait(40)
 assert.deepEqual(read(),paused)
 assert.equal((await api({op:'status'})).job.status,'확인 대기')
 await act('retry',paused)
 const finished=await done()
 assert.equal(finished.status,'승인 대기')
 assert.deepEqual(calls,['owner','owner','qa'])
})
await scenario(async({load,start,done,act,calls})=>{
 const api=load(()=>JSON.stringify({files:[{path:'a.js',content:'const a='}]}))
 await start({review:false,maxHealAttempts:0})
 const state=await done()
 assert.equal(state.status,'실패')
 assert.equal(state.validationExhausted,true)
 assert.equal(state.after['a.js'],'const a=')
 assert.match((await api({op:'status'})).job.retryBlock,/검사 실패/)
 await assert.rejects(act('retry',state),/검사 실패/)
 assert.equal(calls.length,1)
})
console.log('PASS zero-call finalization, full prompt budget, graceful stop and preserved invalid draft at repair ceiling')

// A second disk error during compensation must never say the old approval is safe.
await scenario(async({load,start,done,act,root,read,calls})=>{
 fs.writeFileSync(path.join(root,'b.js'),'const b=1')
 load(()=>JSON.stringify({files:[{path:'a.js',content:'const a=2'},{path:'b.js',content:'const b=2'}]}))
 await start({review:false,names:['a.js','b.js']})
 const ready=await done()
 assert.equal(ready.status,'승인 대기')
 const original=fs.renameSync
 let aWrites=0
 try{
  fs.renameSync=(from,to)=>{
   if(to===path.join(root,'b.js')||to===path.join(root,'a.js')&&++aWrites>1)throw Error('mock disk failure')
   return original(from,to)
  }
  await assert.rejects(act('apply',ready),/복원하지 못했습니다/)
 }finally{fs.renameSync=original}
 const recovery=read()
 assert.equal(recovery.status,'복구 확인 필요')
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=2')
 assert.equal(fs.readFileSync(path.join(root,'b.js'),'utf8'),'const b=1')
 load(()=>assert.fail('no provider call in recovery'))
 await assert.rejects(act('apply',recovery))
 fs.writeFileSync(path.join(root,'a.js'),'const a=7')
 await assert.rejects(act('recover',recovery),/외부 변경/)
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=7')
 fs.writeFileSync(path.join(root,'a.js'),'const a=2')
 await act('recover',recovery)
 assert.equal(read().status,'복구 완료')
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=1')
 assert.equal(calls.length,1)
})
console.log('PASS incomplete compensation, conflict-safe manual recovery and no AI call')

// Exercise the actual SQLite-backed project hub used by the desktop server.
const {projectHub}=await import('../desktop/app/project-hub.mjs')
{
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'hub-stop7-')),root=path.join(home,'src')
 fs.mkdirSync(root);fs.writeFileSync(path.join(root,'a.js'),'const a=1')
 const started=Promise.withResolvers(),late=Promise.withResolvers()
 let abort=false,calls=0
 const first=projectHub(home,async()=>team,async(p,msg,_,hooks)=>{
  calls++;hooks.signal.addEventListener('abort',()=>{abort=true});started.resolve();return late.promise
 })
 let second
 try{
  await first({op:'start',single:true,root,goal:'update',consent:true,ids:['owner','qa'],names:['a.js'],review:true,previous:''})
  await started.promise
  first.close()
  assert(abort)
  second=projectHub(home,async()=>team,async p=>{calls++;return p.id==='owner'?draft:pass})
  const stopped=(await second({op:'status'})).job
  assert.equal(stopped.status,'확인 대기')
  assert.equal(stopped.budget.pending,0)
  assert.equal(stopped.budget.unknown,1)
  late.resolve(draft);await wait(40)
  assert.deepEqual((await second({op:'status'})).job,stopped)
  assert.equal(calls,1)
  await second({op:'retry',id:stopped.id,consent:true})
  let state
  for(let i=0;i<300;i++){
   state=(await second({op:'status'})).job
   if(state.status!=='실행 중')break
   await wait(15)
  }
  assert.equal(state.status,'승인 대기')
  assert.equal(calls,3)
  assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const a=1')
 }finally{first.close();second?.close();fs.rmSync(home,{recursive:true,force:true})}
}
console.log('PASS SQLite hub shutdown, late response rejection, replay only on explicit retry')
