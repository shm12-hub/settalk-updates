import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {DatabaseSync} from 'node:sqlite'
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import output from './cli-output.cjs'
import {secretary} from './secretary.mjs'
import {snapshotTo} from './snapshots.mjs'
import {verifyBackup,retainVerified} from './update-backups.mjs'
import {route} from './worker/office.js'
import {boundedBody} from './worker/request-body.js'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-qa-'))
try{
 const proc=()=>Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill(){this.stopped=true}})
 const ok=proc(),text=output.collect(ok,false,String),bytes=Buffer.from('한글 경계')
 ok.stdout.write(bytes.subarray(0,1));ok.stdout.write(bytes.subarray(1));ok.emit('close',0)
 assert.equal(await text,'한글 경계')
 const huge=proc(),failed=output.collect(huge,false,String)
 huge.stdout.write('가'.repeat(710000))
 await assert.rejects(failed,e=>e.category==='output');assert(huge.stopped)
 console.log('PASS split UTF-8 and bounded CLI output')
 const req=(body,headers={})=>new Request('https://example.invalid/mcp',{method:'POST',headers,body})
 const chunks=new ReadableStream({start(c){c.enqueue(new Uint8Array(4));c.enqueue(new Uint8Array(4));c.close()}})
 await assert.rejects(boundedBody(new Request('https://example.invalid/',{body:chunks,method:'POST',duplex:'half'}),7))
 await assert.rejects(boundedBody(req('abcd',{'content-length':'2'}),8))
 const form=new FormData();form.append('ticket','test')
 const upload=req(form),blob=await boundedBody(upload,4096)
 assert.equal((await new Response(blob,{headers:upload.headers}).formData()).get('ticket'),'test')
 const send=origin=>route(req(JSON.stringify({method:'server/discover'}),{'Content-Type':'application/json',origin}),{})
 assert.equal((await send('https://example.invalid')).status,200)
 assert.equal((await send('https://other.invalid')).status,400)
 console.log('PASS size, multipart and origin checks')
 const staff=['a','b'].map((id,i)=>({id,name:id,provider:i?'agy':'codex',config:{model:id},kind:'guest',role:'담당',chatVersion:1,last:Date.now()}))
 const env={dir:root,DB:{},readOffice:()=>({team:staff})}
 const desk=secretary(env)
 try{
  const get=()=>desk.command({op:'view'}).jobs[0]
  const turn=(d)=>{
   const c=get().tasks[0].call,actor=staff.find(a=>a.id===c.id),ref={id:c.key,stage:'draft'}
   env.DB.officeDesk.handle(actor,'chat-start',ref)
   env.DB.officeDesk.handle(actor,'chat-end',{...ref,...d})
   assert.throws(()=>env.DB.officeDesk.handle(actor,'chat-end',{...ref,...d}))
   desk.tick()
  }
  for(const d of [{text:'통과\n'+'가'.repeat(4998)},{text:'통과\n이유',clipped:true},{text:' '}]){
   desk.command({op:'submit',id:crypto.randomUUID(),goal:'테스트',scope:0,review:true,cap:8})
   turn({text:'가'.repeat(5000)});turn(d)
   const j=get(),t=j.tasks[0]
   assert.equal(j.used,2);assert(t.problem&&!t.call&&!t.review);assert.equal(j.status,'확인 필요')
   assert.throws(()=>desk.command({op:'accept',id:j.id,rev:j.rev}))
   desk.command({op:'cancel',id:j.id,rev:j.rev})
  }
 }finally{desk.close()}
 console.log('PASS 5000 accepted, 5001/empty/partial blocked, no double consumption')
 const db=new DatabaseSync(path.join(root,'orchestration.sqlite'))
 const dir=()=>fs.mkdtempSync(path.join(root,'before-update-'))
 const old=dir(),sets=[]
 for(let i=0;i<5;i++){
  const d=dir();sets.push(d)
  snapshotTo(db,path.join(d,'orchestration.sqlite'))
  retainVerified(root,verifyBackup(root,d))
 }
 db.close()
 assert(fs.existsSync(old));assert.equal(sets.filter(f=>fs.existsSync(f)).length,3)
 const bad=dir();fs.writeFileSync(path.join(bad,'orchestration.sqlite'),'damaged')
 assert.throws(()=>verifyBackup(root,bad))
 const src=import.meta.dirname
 for(const n of ['boot.mjs','snapshots.mjs','stable.mjs','package.json'])fs.copyFileSync(path.join(src,n),path.join(root,n))
 const child=spawnSync(process.execPath,[path.join(root,'boot.mjs')],{encoding:'utf8',env:{...process.env,HOME:root,USERPROFILE:root,SETTALK_BASE:src}})
 assert.notEqual(child.status,0);assert.match(child.stderr,/공개키/)
 console.log('PASS verified backup rotation, unmarked preserved, missing key stops boot')
}finally{fs.rmSync(root,{recursive:true,force:true})}
