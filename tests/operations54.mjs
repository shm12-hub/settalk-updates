import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {reference} from '../desktop/app/integrations.mjs'
import {individualDesk,nextWindow} from '../desktop/app/individual.mjs'
import {secretary} from '../desktop/app/secretary.mjs'

const at=(day,h)=>+new Date(2026,11,day,h)
const night={hours:[22,6]}
assert.equal(nextWindow(night,at(1,6)),at(1,22))
assert.equal(nextWindow(night,at(1,23)),at(1,23))
assert.equal(nextWindow(night,at(2,5)),at(2,5))
assert.equal(nextWindow({hours:[9,18]},at(1,18)),at(2,9))
const person={id:'x',online:true,options:[],name:'기획'}
let saved=JSON.stringify([{...night,scope:0,owner:'x',planner:'x',enabled:true,next:at(1,8),dailyRuns:1,minutes:15}])
const make=()=>individualDesk({read:key=>key==='individual'?saved:'',write:(_,v)=>{saved=v},step:()=>({})})
const jobs=[],tick=hour=>make().tick(at(1,hour),[{staff:[person]}],jobs)
tick(9);assert.equal(jobs.length,0)
tick(22);assert.equal(jobs.length,1)
assert.equal(make().list()[0].next,at(2,0))
jobs[0].closed='실행 완료'
tick(23);assert.equal(jobs.length,1)
tick(24);assert.equal(jobs.length,2)
console.log('PASS overnight window, daily start cap, restart and midnight reset')
const folder={source:'drive',link:'https://drive.google.com/drive/u/0/folders/abc',token:'demo-only'}
const files=await reference(folder,async(url,opt)=>{
 assert.equal(new URL(url).host,'www.googleapis.com')
 assert.equal(new URL(url).searchParams.get('q'),"'abc' in parents and trashed=false")
 assert.equal(opt.redirect,'error')
 return Response.json({files:[{name:'memo',mimeType:'text/plain',id:'doc'},{name:'no',mimeType:'image/png',id:'img'}]})
})
assert.equal(files.files.length,1)
const doc=await reference({...folder,link:files.files[0].link},async url=>{
 assert(url.startsWith('https://www.googleapis.com/drive/v3/files/doc?'))
 return url.includes('fields=')?Response.json({mimeType:'text/plain'}):new Response('memo content')
})
assert.equal(doc.text,'memo content')
console.log('PASS Drive folder restriction, file types and selected document')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-routing-'))
const team=['리서치','보조'].map((name,i)=>({id:name,name,role:name,kind:'guest',provider:'codex',chatVersion:1,config:{model:'model'+i},get last(){return Date.now()}}))
const env={dir,DB:{},readOffice:()=>({team})}
const desk=secretary(env),cmd=(op,d={})=>desk.command({...d,op})
const submit=()=>cmd('submit',{id:crypto.randomUUID(),goal:'리서치 보고서',scope:0,cap:8}).jobs[0]
const job=id=>cmd('view').jobs.find(j=>j.id===id)
function reply(id,text){
 desk.tick()
 const c=job(id).tasks[0].call
 const actor=team.find(x=>x.id===c.id)
 const send=(op,extra)=>env.DB.officeDesk.handle(actor,op,{id:c.key,stage:'draft',...extra})
 const prompt=send('chat-start').text
 send('chat-end',{text})
 return prompt
}
try{
 const first=submit()
 assert.equal(first.tasks[0].call.id,team[0].id)
 reply(first.id,'초안')
 cmd('revise',{id:first.id,index:0,rev:job(first.id).rev,text:'출처 연도 필수'})
 reply(first.id,'근거 2026')
 cmd('accept',{id:first.id,rev:job(first.id).rev})
 const second=submit()
 assert.match(reply(second.id,'근거 2026'),/과거수정사항.*출처 연도 필수/)
 cmd('accept',{id:second.id,rev:job(second.id).rev})
 const memory=cmd('memory-view',{scope:0,owner:team[0].id})
 assert.equal(memory.entries[0].uses,2)
 assert.equal(memory.entries.length,1)
 console.log('PASS correction recall, duplicate result consolidation')
 cmd('model-limit',{model:'model0',limit:1,previous:0})
 const routed=submit()
 assert.equal(routed.tasks[0].call.id,team[1].id)
 assert.equal(routed.tasks[0].history[0].stage,'한도 대체 배정')
 assert(!reply(routed.id,'다른 결과').includes('출처 연도 필수'))
 console.log('PASS model-aware reassignment and isolated memory')
}finally{desk.close();fs.rmSync(dir,{recursive:true,force:true})}
