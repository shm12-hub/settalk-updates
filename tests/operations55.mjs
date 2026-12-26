import assert from 'node:assert/strict'
import {research,researchPlan} from '../desktop/app/research.mjs'
import {uploadResult} from '../desktop/app/integrations.mjs'
import {secretary} from '../desktop/app/secretary.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
const start='https://docs.python.org/ko/3/'
for(const url of ['https://docs.python.org.example.org/','http://localhost/','https://example.org@docs.python.org/',start+'?private=x'])assert.throws(()=>researchPlan('docs','async',{start:url}))
if(process.env.SETTALK_TEST_CHROME){
 const seen=[]
 const get=async url=>{
  seen.push(url)
  const html=url===start?'<a href="https://nodejs.org/async">async task</a><a href="/ko/3/slow">task</a><a href="/ko/3/fast">async task</a>':url.endsWith('fast')?'<main><h1>Async task</h1><p>first</p><a href="/ko/3/fast#again">task</a></main>':'<article><p>task second</p></article>'
  return new Response(html,{headers:{'Content-Type':'text/html'}})
 }
 const out=JSON.parse(await research({kind:'docs',query:'async task',pages:2,start},get,process.env.SETTALK_TEST_CHROME,JSON.parse(process.env.SETTALK_TEST_ARGS||'[]')))
 assert.deepEqual(seen,[start,start+'fast',start+'slow'])
 assert.equal(out.rows[0].text,'first')
 assert.equal(out.rows[1].text,'task second')
 console.log('PASS documentation traversal, relevance, deduplication and origin boundary')
}
const sha='a'.repeat(40),urls=[]
const status=await research({kind:'github',query:'https://github.com/demo/app/pull/12/checks'},async url=>{
 urls.push(url)
 return Response.json(url.endsWith('/12')?{head:{sha},title:'demo'}:{check_runs:[{name:'lint',status:'completed',conclusion:'failure'}],total_count:1})
})
assert.match(status,/failure/);assert(urls[1].includes(sha))
const dest='https://drive.google.com/drive/folders/data'
const send=parent=>async(url,opt)=>{
 assert(opt.body.includes('"parents":["data"]'));assert.equal(new URL(url).host,'www.googleapis.com')
 return Response.json({parents:[parent],id:'file',size:3,sha256Checksum:'hash'})
}
const store=(parent,folder=dest)=>uploadResult({name:'a.txt',text:'abc',digest:'hash'},'demo-only',send(parent),folder)
assert((await store('data')).url.endsWith('file'))
await assert.rejects(store('wrong'))
await assert.rejects(store('data','https://invalid.example/drive/folders/data'))
console.log('PASS PR head checks and Drive destination confirmation')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'meter-'))
const person={id:'qa',name:'tester',role:'qa',kind:'guest',provider:'codex',config:{model:'demo'},chatVersion:1,get last(){return Date.now()}}
const env={dir,DB:{},readOffice:()=>({team:[person]})}
let desk=secretary(env)
const cmd=(op,fields={})=>desk.command({op,...fields})
try{
 cmd('daily-limit',{previous:0,limit:3})
 for(const source of ['프로젝트','토론','유지보수'])desk.direct(0,person,source)
 desk.close();desk=secretary(env)
 assert.throws(()=>desk.direct(0,person,'토론'),/한도/)
 assert.equal(cmd('view').usage.used,3)
 cmd('daily-limit',{previous:3,limit:0})
 cmd('model-limit',{model:'demo',limit:3,previous:0})
 assert.throws(()=>desk.direct(0,person,'프로젝트'),/한도/)
 cmd('model-limit',{model:'demo',limit:0,previous:3})
 cmd('employee-limit',{space:0,owner:'qa',limit:3,previous:0})
 assert.throws(()=>desk.direct(0,person,'유지보수'),/한도/)
 cmd('employee-limit',{space:0,owner:'qa',limit:0,previous:3})
 console.log('PASS project, discussion and maintenance shared limits after restart')
 function complete(answer){
  const j=cmd('submit',{id:crypto.randomUUID(),scope:0,cap:8,goal:'자료 분석'}).jobs[0]
  const c=j.tasks[0].call
  const act=(op,text)=>env.DB.officeDesk.handle(person,op,{id:c.key,stage:'draft',text})
  const prompt=act('chat-start').text
  act('chat-end',answer)
  cmd('accept',{id:j.id,rev:cmd('view').jobs[0].rev})
  return prompt
 }
 complete('sample-result')
 const owner={scope:0,owner:'qa'},m=cmd('memory-view',owner)
 const rate=(rating,revision)=>cmd('memory-rate',{...owner,revision,rating,key:m.entries[0].key})
 rate('excluded',m.revision)
 assert.throws(()=>rate('neutral',m.revision))
 assert(!complete('another').includes('sample-result'))
 rate('helpful',cmd('memory-view',owner).revision)
 assert(complete('third').includes('sample-result'))
 console.log('PASS experience exclusion, stale-rating rejection, restoration')
}finally{desk.close();fs.rmSync(dir,{recursive:true,force:true})}
