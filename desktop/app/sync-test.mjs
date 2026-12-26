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
