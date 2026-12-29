import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {officeSearch} from '../desktop/app/office-store.mjs'
import {readStream,streamCall,snapshot} from '../desktop/app/providers/stream.mjs'
import {respond} from '../desktop/app/providers/index.mjs'
import {rules,withImages} from '../desktop/app/input-context.mjs'
import {controls} from '../desktop/app/project-control.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
const s='data: {"choices":[{"delta":{"content":"한글 "}}]}\n\n{"message":{"content":"완료"},"done":true}\n'
const chunks=Array.from(Buffer.from(s),b=>Buffer.from([b]))
const parts=[]
assert.equal(await respond({provider:'ollama',model:'fixture'},'질문',{onDelta:d=>parts.push(d),request:async(_,o)=>{
 assert.equal(JSON.parse(o.body).stream,true);return {ok:true,body:chunks}
}}),'한글 완료')
assert.equal(parts.join(''),'한글 완료')
await assert.rejects(readStream([Buffer.alloc(192001)],'gemini'))
await assert.rejects(readStream([Buffer.from('data: {"response":"partial"}\n')],'local'))
await assert.rejects(readStream([Buffer.from('password=12345678\n')],'gemini'))
const stream=streamCall('room','test','직원')
stream.onDelta('test')
assert.equal(snapshot('other').length,0)
assert.equal(snapshot('room')[0].text,'test')
stream.close();assert.equal(snapshot('room').length,0)
const db=new DatabaseSync(':memory:')
try{
 const rows=[{kind:'업무',title:'검토할 자료',id:1}]
 assert.equal(officeSearch(db,'a',rows,'검토할').length,1)
 assert.equal(officeSearch(db,'b',[],'검토할').length,0)
 assert.equal(officeSearch(db,'a',rows,'검토').length,1)
}finally{db.close()}
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ctx-'))
try{
 fs.writeFileSync(path.join(root,'AGENTS.md'),'규칙')
 fs.writeFileSync(path.join(root,'CLAUDE.md'),'password=12345678')
 assert.deepEqual(rules(root),[{name:'AGENTS.md',text:'규칙'}])
 const png='data:image/png;base64,'+fs.readFileSync('desktop/app/public/staff.png').toString('base64')
 assert.equal(await withImages([png],a=>a.length),1)
 await assert.rejects(withImages([png.replace('png','jpeg')],()=>{}))
 await assert.rejects(withImages(Array(5).fill(png),()=>{}))
}finally{fs.rmSync(root,{recursive:true,force:true})}
const job={mode:'ask',stream:[]}
const ctl=controls(job,()=>{},()=>{})
const pending=ctl.command('node --test')
await new Promise(r=>setImmediate(r))
ctl.action({op:'permit',nonce:job.pending[0].id,choice:'once'})
await pending
await controls({mode:'auto',stream:[]},()=>{},()=>{}).command('node --test')
console.log('PASS stream bounds, isolation, project context, image validation, search and approval')
