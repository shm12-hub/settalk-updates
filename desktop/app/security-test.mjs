import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {sessionStore} from './session-store.mjs'
import {bridge} from './sync.mjs'
import {client} from './mobile/net.mjs'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-session-'))
const file=path.join(root,'sync.json')
const saved={owner:'office',access:'dummy-access',refresh:'dummy-refresh',device:crypto.randomUUID(),expires:Date.now()+3600000}
const old=JSON.stringify(saved)
const original=global.fetch
const records=new Map()
function fake(bytes,op){
 if(op==='Unprotect'){
  const b=records.get(bytes.toString())
  if(!b)throw Error('unavailable')
  return b
 }
 const id=crypto.randomUUID()
 records.set(id,bytes)
 return Buffer.from(id)
}
try{
 fs.writeFileSync(file,old)
 const failed=sessionStore(root,()=>{throw Error('unavailable')})
 const paused=bridge({},root,{store:failed})
 try{
  assert.equal((await paused({op:'status'})).needsClear,true)
  await assert.rejects(paused({op:'login'}))
  assert.equal(fs.readFileSync(file,'utf8'),old)
 }finally{paused.close()}
 const store=sessionStore(root,fake)
 fs.writeFileSync(file+'.tmp',old)
 assert.deepEqual(store.read(),saved)
 assert(!fs.existsSync(file+'.tmp'))
 const sealed=fs.readFileSync(file,'utf8')
 assert(!sealed.includes(saved.refresh)&&!sealed.includes(saved.access))
 assert.deepEqual(store.read(),saved)
 assert.throws(()=>failed.write(saved))
 assert.equal(fs.readFileSync(file,'utf8'),sealed)
 if(process.platform==='win32'){
  const real=sessionStore(root)
  real.write(saved)
  assert.deepEqual(real.read(),saved)
  assert(!fs.readFileSync(file,'utf8').includes(saved.refresh))
  store.write(saved)
  console.log('PASS Windows DPAPI round trip')
 }else console.log('SKIP native DPAPI (requires Windows)')
 fs.writeFileSync(path.join(root,'sync-paused'),'1')
 const disconnect=bridge({},root,{store,makeClient:()=>({logout:async()=>{throw Error('offline')}})})
 try{
  const off=await disconnect({op:'off'})
  assert(!off.connected&&!fs.existsSync(file))
  assert.match(off.status,/미확인/)
 }finally{disconnect.close()}
 console.log('PASS migration, failure preservation, stale temp cleanup, offline disconnect')
 const requests=[]
 let finish
 global.fetch=async(url,options)=>{
  requests.push([url,options])
  if(url.includes('/token?'))return new Promise(resolve=>{finish=()=>resolve(Response.json({user:{id:'office'},access_token:'rotated',refresh_token:'next',expires_in:3600}))})
  return new Response(null,{status:204})
 }
 let n=0
 const db=client({...saved,expires:0},()=>n++)
 const a=db('a'),b=db('b')
 const out=db.logout()
 const pending=Promise.all([assert.rejects(a),assert.rejects(b),out,db.logout()])
 finish()
 await pending
 assert.equal(n,0)
 assert.equal(requests.length,2)
 assert(requests[1][0].endsWith('/logout?scope=local'))
 assert.equal(requests[1][1].headers.Authorization,'Bearer rotated')
 assert(requests.every(([,o])=>o.redirect==='error'))
 await assert.rejects(db('after'))
 console.log('PASS simultaneous refresh and logout, one local revoke, closed client')
 const mobile=fs.readFileSync(new URL('./mobile/ui.mjs',import.meta.url),'utf8')
 assert.deepEqual(mobile.match(/localStorage.\w+/g),['localStorage.removeItem'])
 console.log('PASS mobile persistent auth removal check')
}finally{global.fetch=original;fs.rmSync(root,{recursive:true,force:true})}
