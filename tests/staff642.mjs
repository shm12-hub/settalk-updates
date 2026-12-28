import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
import {extraSeats} from '../desktop/app/worker/staff-models.js'
import pc from '../desktop/app/pc.cjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'staff642-'))
const uid='settalk-development',env=storage(dir,uid)
env.DB.pcModels=()=>null
try{
 const expectedOffice=env.officeKey.slice(0,10).toUpperCase()
 let calls=0
 for(const [provider,adapter] of Object.entries(extraSeats)){
  const config={model:'demo/model:3b',effort:'auto'}
  const {ticket}=await office(env.DB,uid,'register-staff',{provider,name:'직원'+calls,level:2,role:'개발',config,expectedOffice})
  await office(env.DB,null,'enter',{ticket,connector:provider,chatVersion:1,catalog:[{model:config.model,efforts:['auto']}],config})
  const person=await office(env.DB,null,'state',{ticket})
  assert.equal(person.provider,provider)
  assert.deepEqual(person.config,config)
  const answer=await pc.projectAsk(person,'fixture','worker'+calls,{
   run:async name=>{assert.equal(name,adapter);calls++;return 'ok'},
   request:async url=>{assert(url.startsWith('http://127.0.0.1:'));calls++;return Response.json({choices:[{message:{content:'ok'}}]})}})
  assert.equal(answer,'ok')
 }
 assert.equal(calls,5)
 const person={provider:'ollama',config:{model:'local',effort:'auto'}}
 await assert.rejects(pc.projectAsk(person,'fixture','limit',{request:async()=>new Response('',{status:429})}),{category:'quota'})
 await assert.rejects(pc.projectAsk(person,'fixture','abort',{signal:AbortSignal.abort()}))
 console.log('PASS five additional staff connectors, isolated registration, simulated answers, quota and cancellation')
}finally{env.close();fs.rmSync(dir,{recursive:true,force:true})}
