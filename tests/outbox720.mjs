import assert from 'node:assert/strict'
import {once} from 'node:events'
import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {miniapp,retryOutbox} from '../desktop/app/miniapp-store.mjs'
import {create,storage} from '../desktop/app/server.mjs'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'retry-'))
const other=path.join(home,'development')
const main=storage(home),dev=storage(other,'settalk-development')
const timer=global.setInterval
let server,clock
function sql(dir,name,fn){
 const db=new DatabaseSync(path.join(dir,name+'.sqlite'))
 try{return fn(db)}finally{db.close()}
}
function seed(dir,rev){
 const app='volunteer'
 const {id}=miniapp(dir,{app,op:'preview',rev,values:['00'+rev,'가','2026-12-03','09:00','90','완료']})
 miniapp(dir,{app,op:'commit',id})
 return id
}
try{
 retryOutbox(other,()=>assert.fail())
 assert(!fs.existsSync(path.join(other,'miniapps.sqlite')))
 const id=seed(home,0),second=seed(other,0)
 global.setInterval=(fn,ms,...args)=>{
  const handle=timer(fn,ms,...args)
  if(fn.name==='drainOutboxes'&&ms===30000)clock={tick:fn,handle}
  return handle
 }
 server=create(main,'a'.repeat(64),()=>{},dev,{})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 for(let i=0;!clock&&i<100;i++)await new Promise(r=>setTimeout(r,10))
 assert(clock)
 const receipts=()=>sql(home,'orchestration',db=>new Map(db.prepare('SELECT event_id,office FROM app_receipts').all().map(r=>[r.event_id,r.office])))
 assert.equal(receipts().get(id),main.officeKey)
 assert.equal(receipts().get(second),dev.officeKey)
 sql(home,'miniapps',db=>db.exec('UPDATE events SET sent=0'))
 const next=seed(other,1)
 assert(!receipts().has(next))
 if(process.env.SETTALK_WAIT_OUTBOX==='1'){
  for(let n=0;n<70&&!receipts().has(next);n++)await new Promise(r=>setTimeout(r,500))
 }else clock.tick()
 assert.equal(receipts().get(next),dev.officeKey)
 assert.equal(receipts().size,3)
 assert.equal(sql(home,'miniapps',db=>db.prepare('SELECT sent FROM events').get().sent),1)
 console.log('PASS Outbox startup, office separation, duplicate replay',process.env.SETTALK_WAIT_OUTBOX==='1'?'real timer':'simulated timer')
}finally{
 global.setInterval=timer
 if(server?.listening)await new Promise(r=>server.close(r))
 main.close();dev.close()
 fs.rmSync(home,{recursive:true,force:true})
}
