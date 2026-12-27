import {storage,create} from './server.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {once} from 'node:events'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-test-'))
let env=storage(dir)
const secret='test-'+crypto.randomUUID(),server=create(env,secret)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const call=(route,data={},owner=true,origin='http://127.0.0.1:39178')=>new Promise(async(resolve,reject)=>{
 const {request}=await import('node:http')
 const r=request({host:'127.0.0.1',port:server.address().port,path:route,method:'POST',headers:{host:'127.0.0.1:39178',origin,'content-type':'application/json',...(owner?{'x-office':secret}:{})}},res=>{
 let body='';res.on('data',b=>body+=b);res.on('end',()=>resolve({status:res.statusCode,...JSON.parse(body)}))
 });r.on('error',reject);r.end(JSON.stringify(data))
})
try{
 assert.equal((await call('/local/health',{},false)).status,403)
 const health=await call('/local/health',{check:true})
 assert.equal(health.checks.length,3)
 assert(health.checks.every(x=>x.ok))
 assert.equal((await call('/api/state',{},false)).status,403)
 assert.equal((await call('/api/state',{},true,'https://other.local')).status,403)
 const s=await call('/api/state')
 assert.equal(s.me,'me')
 const fixture=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):{format:'settalk-personal-v1',data:{title:'사무실',log:[],jobs:[],team:[{id:crypto.randomUUID(),kind:'guest',provider:'browser',name:'Muse',pic:2,role:'인스타',level:6,hash:'fake'}]}}
 env.downloads=dir
 fs.writeFileSync(path.join(dir,'SetTalk-0123456789.json'),JSON.stringify(fixture))
 const v=await call('/local/candidate')
 assert.equal(v.people,fixture.data.team.length)
 assert(!v.data)
 assert.equal((await call('/local/restore-candidate',{id:'0'.repeat(64)})).status,400)
 assert.equal((await call('/local/restore-candidate',{id:v.id})).ok,true)
 assert.equal((await call('/local/import',fixture)).status,400)
 const imported=await call('/api/state')
 assert.equal(imported.off,true);assert.equal(imported.team.length,fixture.data.team.length)
 assert.equal((await call('/api/company',{op:'shift',off:false})).status,200)
 assert.equal((await call('/api/title',{name:'로컬 테스트'})).status,200)
 const invite=await call('/api/invite',{name:'테스트계정',role:'자료',level:1,provider:'browser'})
 assert(invite.ticket)
 assert.equal((await call('/api/enter',{ticket:invite.ticket},false)).status,200)
 assert.equal((await call('/api/state',{ticket:invite.ticket},false)).id,invite.id)
 assert.equal((await call('/local/pc/list',{room:imported.officeCode})).status,200)
 const relink=await call('/api/relink',{id:invite.id})
 assert.equal((await call('/api/state',{ticket:invite.ticket},false)).status,400)
 assert.equal((await call('/api/state',{ticket:relink.ticket},false)).id,invite.id)
 const backup=await call('/local/export')
 assert(!backup.data.team.some(a=>a.hash));assert.equal(backup.data.invites.length,0)
 env.snapshot();env.close();env=storage(dir)
 assert.equal(env.backup().data.title,'로컬 테스트')
 assert.equal(env.backup().data.team.length,imported.team.length+1)
 assert.equal(fs.readdirSync(dir).filter(x=>/^office(-[0-9-]+)?[.]sqlite$/.test(x)).length,2)
 assert(fs.existsSync(path.join(dir,'orchestration.sqlite')))
 console.log('PASS auth, scoped invitation, import '+imported.team.length+', overwrite protection, clock-in, connector, backup, reopen')
}finally{await new Promise(resolve=>server.close(resolve));env.close();fs.rmSync(dir,{recursive:true,force:true})}
import {gateway} from './remote.mjs'
import {update} from './update.mjs'
import {createHash} from 'node:crypto'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-private-'))
try{
 fs.writeFileSync(path.join(tmp,'update-repo.txt'),'demo/private')
 await assert.rejects(update(tmp,async()=>JSON.stringify({isPrivate:false})),/공개/)
 const mock=async args=>{
  if(args[0]==='repo')return JSON.stringify({isPrivate:true,viewerPermission:'ADMIN',nameWithOwner:'demo/private'})
  if(args[1]==='view')return JSON.stringify({tagName:'v'+(Number(JSON.parse(fs.readFileSync(new URL('./package.json',import.meta.url))).version.split('.')[0])+1)+'.0.0',assets:[{name:'SetTalk-Portable.zip',size:8,digest:'sha256:'+createHash('sha256').update('MZsample').digest('hex')}]})
  fs.writeFileSync(path.join(args.at(-1),'SetTalk-Portable.zip'),'MZsample')
 }
 await assert.rejects(update(tmp,mock),/준비 실패/)
 const g=gateway('https://127.0.0.1:39910',secret)
 g.server.listen(39910,'127.0.0.1')
 await once(g.server,'listening')
 try{
  const code=g.pair().link.split('=')[1]
  const pair=()=>fetch('http://127.0.0.1:39910/local/pair',{method:'POST',headers:{'x-pair':code}})
  assert.equal((await pair()).status,200);assert.equal((await pair()).status,403)
  assert.equal((await fetch('http://127.0.0.1:39910/local/quit',{method:'POST'})).status,403)
  console.log('PASS one-time pairing, PC control isolation, reject public updates, mock private release')
 }finally{g.server.close()}
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
