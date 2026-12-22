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
