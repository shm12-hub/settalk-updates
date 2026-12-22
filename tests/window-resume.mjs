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
