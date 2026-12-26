import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {storage} from './server.mjs'
import {office} from './worker/office.js'
import {bridge,tick} from './sync.mjs'
import {diagnostics} from './diagnostics.mjs'
import {syncDelay,checkPoll} from './sync-policy.mjs'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-multi-'))
const normal=Date.now
let active=null,polls=0,stale=false
const written=[],all=[]
const makeClient=auth=>async(url,body)=>{
 if(url==='rpc/st_poll'){
  polls++
  active??=body.device_id
  return {busy:body.device_id!==active}
 }
 if(url.startsWith('st_sections'))written.push(auth.owner)
 else throw Error('unexpected')
}
const sessions=new Map()
const deps=home=>({makeClient,store:{read:()=>sessions.get(home),write:s=>sessions.set(home,s),clear:()=>sessions.delete(home)},signIn:async owner=>({owner,expires:Date.now()+3600000,access:'private-access',refresh:'private-refresh'})})
async function create(name){
 const home=path.join(root,name),env=storage(home)
 all.push(env)
 await office(env.DB,'settalk-personal','state',{})
 env.restore({format:'settalk-personal-v1',data:{title:name,log:[],jobs:[],team:[{id:crypto.randomUUID(),kind:'guest',provider:'browser',name:'Muse',pic:2,role:'test',level:6,hash:'fake'}]}})
 env.health=diagnostics(home)
 env.sync=bridge(env,home,deps(home))
 await env.sync({op:'login',email:name})
 return env
}
try{
 const a=await create('home'),b=await create('classroom')
 assert.deepEqual(written,['home'])
 assert((await b.sync({op:'status'})).paused)
 b.sync.close();b.sync=bridge(b,b.dir,deps(b.dir))
 assert((await b.sync({op:'status'})).paused)
 assert.equal(polls,2)
 assert((await b.sync({op:'resume'})).paused)
 assert.equal(written.length,1)
 await a.sync({op:'off'});active=null
 assert(!(await b.sync({op:'resume'})).paused)
 assert.deepEqual(written,['home','classroom'])
 assert.deepEqual([0,1,2,3,9].map(syncDelay),[15000,30000,60000,120000,120000])
 assert.throws(()=>checkPoll({id:'invalid'},0))
 await assert.rejects(tick(b,async url=>{
  if(url==='rpc/st_poll'){Date.now=()=>normal()+60000;return {}}
  stale=true
 },'classroom',{}),/시간/)
 Date.now=normal;assert(!stale)
 console.log('PASS two SQLite offices, conflict, persistent pause, manual resume, stale writes blocked')
 const log=b.health
 for(let i=0;i<125;i++)log.record(i%2?'sync':'backup')
 log.record('private-access')
 const raw=fs.readFileSync(path.join(b.dir,'health.json'),'utf8')
 assert.equal(JSON.parse(raw).length,80)
 assert(!/private|classroom|home|Muse/.test(raw))
 assert.equal(diagnostics(b.dir).view().events.length,15)
 console.log('PASS bounded local diagnostics, no credentials or office data')
}finally{
 Date.now=normal
 for(const env of all){env.sync?.close();env.close()}
 fs.rmSync(root,{recursive:true,force:true})
}

{
 const {project,command}=await import('./sync.mjs')
 const {talk,room}=project({team:[],log:[{from:'me',text:'public'},{to:'employee',text:'private'},{to:'me',text:'secret'}],huddle:{messages:[{from:'me',to:'employee',body:'request'}]}})
 assert.deepEqual(talk.map(m=>[m.public,m.text]),[[true,'public']])
 assert.equal(room[0].employee,'employee')
 assert.equal(command({},{kind:'ask',body:{to:'team',text:'hello'}})[0],'send')
 console.log('PASS mobile team privacy and employee routing')
}
{
 const {project,command}=await import('./sync.mjs')
 const {storage}=await import('./server.mjs')
 const {office}=await import('./worker/office.js')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mobile-chat-')),env=storage(dir)
 try{
  const api=(op,d={})=>office(env.DB,d.ticket?null:'settalk-personal',op,d)
  const {ticket,id}=await api('invite',{name:'직원',provider:'codex',role:'개발'})
  await api('enter',{ticket,connector:'codex',chatVersion:1,catalog:[{model:'model-test',efforts:['high']}],config:{model:'model-test',effort:'high'}})
  const state=await api('state')
  assert(project(state).staff.team.find(a=>a.id===id).ready)
  for(const body of [{to:'team',text:'@전체 출석체크',targets:[id]},{to:id,text:'직원 질문'}]){
   const args=command(state,{kind:'ask',body}),key=crypto.randomUUID()
   await env.once(key,...args);await env.once(key,...args)
  }
  const v=project(await api('state'))
  assert.equal(v.talk.filter(m=>m.text==='@전체 출석체크').length,1)
  assert.equal(v.room.filter(m=>m.employee===id&&m.text==='직원 질문').length,1)
  assert.equal((await api('state',{ticket})).questions.length,2)
  console.log('PASS PC delivery and idempotency of mobile team and individual requests')
 }finally{env.close();fs.rmSync(dir,{recursive:true,force:true})}
}

{
 const {reportOffice}=await import('./sync.mjs')
 const {create:serve}=await import('./server.mjs')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mobile-reports-'))
 const main=storage(dir),dev=storage(path.join(dir,'dev'),'settalk-development')
 const server=serve(main,'sample',()=>{},dev)
 const full='가'.repeat(4100)+'끝'
 const fixture=reportOffice('main','기본',{
  log:[{id:'1',text:'공개'},{id:'2',replyTo:'1',text:'답장',name:'직원'},{id:'3',to:'a',text:'개인'},{id:'4',replyTo:'3',text:'비공개'},{id:'5',replyTo:'1',to:'me',text:'개인'}],
  deliveries:[{key:'chat:2',desk:'비서',at:100}],
  development:{id:'dev',goal:'개발 확인',status:'검토 대기',steps:[{label:'개발',answer:full}]},
  cards:[{id:'card',stage:'approve',project:'서비스',text:'카드',result:'제출',feedback:'검수'}],
  reports:[{id:'past',title:'이전 프로젝트',steps:[{name:'이전',output:'이전 결과'}]}],
  jobs:[{id:'job',goal:'업무',result:'최종',events:[]}]
 },[{id:'desk',spaces:[0],status:'결과 확인',tasks:[{result:'전체',history:[{name:'검토자',text:'통과'}],call:{prompt:'내부'}}]},
 {id:'ind',individual:true,spaces:[0],tasks:[]},{id:'other',spaces:[1],goal:'타사무실'}])
 assert.equal(fixture.rows.length,7)
 assert.equal(fixture.rows.find(r=>r.key==='chat:2').via,'비서')
 assert(!/개인|비공개|내부|타사무실/.test(JSON.stringify(fixture)))
 assert(JSON.stringify(fixture).includes(full))
 const records=[]
 try{
  await office(main.DB,'settalk-personal','state',{})
  await office(main.DB,'settalk-personal','send',{text:'보고함 테스트'})
  await office(dev.DB,'settalk-development','title',{name:'검증팀'})
  await office(dev.DB,'settalk-development','board',{action:'new',project:'실제 개발',text:'작업',level:2})
  const ctx=await main.reportOffices()
  assert.equal(ctx.offices[1].title,'검증팀')
  assert.deepEqual(ctx.warnings,[])
  const settings=deps(dir)
  main.sync=bridge(main,dir,{...settings,makeClient:()=>async(url,body)=>{
   if(url==='rpc/st_poll')return {}
   records.push(body.find(v=>v.slot==='work').payload)
  }})
  await main.sync({op:'login',email:'user'})
  assert(!records.at(-1).inbox)
  await main.sync({op:'reports-on'})
  assert.equal(records.at(-1).inbox.offices.length,2)
  assert(sessions.get(dir).reports)
  await main.sync({op:'mobile-on'})
  assert(records.at(-1).inbox.grant&&records.at(-1).inbox.offices[1].chat)
  await main.sync({op:'mobile-off'})
  assert(!records.at(-1).inbox.grant&&!records.at(-1).inbox.offices[1].chat)
  await main.sync({op:'mobile-on'})
  await main.sync({op:'reports-off'})
  assert(!records.at(-1).inbox)
  console.log('PASS mobile report scopes, full results, privacy, consent and removal')
 }finally{server.emit('close');main.close();dev.close();fs.rmSync(dir,{recursive:true,force:true})}
}
