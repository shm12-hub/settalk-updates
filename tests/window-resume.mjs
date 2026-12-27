import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHash,randomBytes} from 'node:crypto'
import {request} from 'node:http'
import {once} from 'node:events'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-resume-'))
process.env.HOME=process.env.USERPROFILE=dir
const {storage,create}=await import('../desktop/app/server.mjs')
const key=randomBytes(32).toString('hex'),session=randomBytes(32).toString('hex')
const state={ready:false,digest:createHash('sha256').update(key).digest('hex'),until:0}
const app=storage(dir),server=create(app,session,undefined,null,state)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const host='127.0.0.1:39178'
function resume(proof,extra={}){
 return new Promise((resolve,reject)=>{
  const headers={host,origin:'http://'+host,'x-settalk-return':proof,...extra}
  request({hostname:'127.0.0.1',port:server.address().port,path:'/resume-window',method:'POST',headers},res=>{
   let body=''
   res.on('data',b=>body+=b)
   res.on('end',()=>resolve([res.statusCode,JSON.parse(body)]))
  }).on('error',reject).end()
 })
}
try{
 assert.equal((await resume(key))[0],503)
 state.ready=true
 assert.equal((await resume(key))[0],403)
 state.until=Date.now()+60000
 for(const extra of [{origin:'https://example.org'},{'x-remote-device':'yes'}])assert.equal((await resume(key,extra))[0],403)
 assert.equal((await resume('0'.repeat(64)))[0],403)
 assert.deepEqual(await resume(key),[200,{session}])
 assert.equal((await resume(key))[0],403)
 console.log('PASS local window resume, readiness, expiry, origin, device, single use')
}finally{
 await new Promise(resolve=>server.close(resolve))
 app.close()
 fs.rmSync(dir,{recursive:true,force:true})
}

// Exercise the actual update dialog without launching, downloading or installing a package.
const {runInNewContext}=await import('node:vm')
const first=fs.readFileSync(new URL('../desktop/app/public/first.js',import.meta.url),'utf8')
for(const version of ['6.0.0','5.5.1',undefined]){
 const status={},calls=[]
 let reloads=0
 const ui={button:{childNodes:[]},modal:{},$:()=>status,show(){},put:()=>({}),AbortSignal,
  location:{reload(){reloads++}},sessionStorage:{},setTimeout:fn=>fn(),
  fetch:async()=>({ok:true,json:async()=>({session})}),
  localAction:async op=>{
   calls.push(op)
   if(op==='restart-update')return {ok:true,relaunch:true,returnKey:key}
   if(!version)throw Error('offline')
   return {version}
  }}
 await runInNewContext(first+"\napplyUpdate(button,'v6.0.0')",ui)
 assert.deepEqual(calls,['restart-update','update'])
 assert.equal(reloads,version==='6.0.0'?1:0)
 if(!reloads)assert.match(status.textContent,/적용 여부/)
}
console.log('PASS simulated relaunch version match, mismatch and unavailable status without a second install')
