import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {controller} from './project.mjs'
import {setTimeout as wait} from 'node:timers/promises'
const base=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-qa-')),root=path.join(base,'app'),dir=path.join(base,'data')
fs.mkdirSync(root)
const team=['lead','dev','qa'].map(id=>({id,name:id,config:{model:'demo',effort:'high'}}))
const roster=async()=>team
let tries=0,busy=0,peak=0
const ask=async(a,msg)=>{
 if(msg.includes('인덱스는'))return '{"tasks":[{"index":0,"task":"code"},{"index":1,"task":"test"}]}'
 if(msg.includes('수정 제안')){
  busy++;peak=Math.max(peak,busy);await wait(30);busy--
  if(a.id==='dev')throw Error('quota')
  return 'checked'
 }
 return JSON.stringify({files:[{path:'app.mjs',content:++tries===1?'export default 7':'export default 42'},{path:'new.js',content:'// new'}]})
}
let api=controller(dir,roster,ask)
const f=path.join(root,'app.mjs')
const start={op:'start',goal:'fix',ids:team.map(a=>a.id),previous:'',names:['app.mjs','new.js','a.test.mjs'],root,consent:true,test:true,fallback:true}
async function done(){
 for(let i=0;i<200;i++){
  const {job}=await api({op:'status'})
  if(job.status!=='실행 중')return job
  await wait(50)
 }
 throw Error('timeout')
}
try{
 fs.writeFileSync(f,'export default 1')
 fs.writeFileSync(path.join(root,'a.test.mjs'),"import x from './app.mjs';import test from 'node:test';test('answer',()=>{if(x!==42)throw Error('wrong')})")
 for(const n of ['../other.js','.env','secrets.js','/etc/passwd','con.js'])await assert.rejects(api({...start,names:[n]}))
 await api(start)
 await assert.rejects(api(start))
 const result=await done()
 assert.equal(result.status,'승인 대기',result.report)
 assert.equal(peak,2);assert.equal(tries,2);assert(result.events.some(e=>e.includes('quota')))
 assert.equal(fs.readFileSync(f,'utf8'),'export default 1')
 api=controller(dir,roster,ask)
 const id=result.id
 await assert.rejects(api({op:'recheck',id}))
 const checked=await api({op:'recheck',id,consent:true})
 assert.equal(checked.job.status,'승인 대기')
 assert.equal(checked.job.recheckFailed,false)
 assert.equal(tries,2)
 fs.writeFileSync(f,'user edit')
 await assert.rejects(api({op:'recheck',id,consent:true}))
 await assert.rejects(api({op:'apply',id}),/덮어/)
 fs.writeFileSync(f,'export default 1')
 await api({op:'apply',id})
 assert.equal(fs.readFileSync(f,'utf8'),'export default 42')
 assert(fs.existsSync(path.join(root,'new.js')))
 await api({op:'undo',id})
 assert(!fs.existsSync(path.join(root,'new.js')))
 assert.equal(fs.readFileSync(f,'utf8'),'export default 1')
 const second=await api({...start,previous:id})
 await api({op:'cancel',id:second.job.id});await wait(100)
 assert.equal((await done()).status,'취소')
 console.log('PASS parallel tasks, fallback, failed test, correction, restart, conflict, approve, undo, cancel, restricted paths')
}finally{fs.rmSync(base,{recursive:true,force:true})}
