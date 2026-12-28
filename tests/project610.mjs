import {controller} from '../desktop/app/project.mjs'
import {inspectFiles,materialize} from '../desktop/app/project-files.mjs'
import {isolatedCheck,runnerName} from '../desktop/app/project-checks.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'

const home=fs.mkdtempSync(path.join(os.tmpdir(),'project-610-'))
try{
 const root=path.join(home,'source');fs.mkdirSync(root)
 const file=path.join(root,'secretary.js')
 const original='// filler\n'.repeat(15000)+'const answer=41\n'
 fs.writeFileSync(file,original)
 fs.writeFileSync(path.join(root,'secretary.test.js'),"require('./secretary.js');require('node:test')('load',()=>{})")
 fs.writeFileSync(path.join(root,'secret.js'),'const answer=0')
 fs.writeFileSync(path.join(root,'other.js'),'const password="privatefixture"')
 const roster=async()=>[{id:'a',name:'test',provider:'codex',config:{model:'mock',effort:'low'}}]
 let calls=0
 const api=controller(path.join(home,'data'),roster,async(a,msg)=>{
  calls++
  if(calls===1)return JSON.stringify({tool:{op:'search',term:'answer'}})
  if(calls===2)return JSON.stringify({tool:{op:'read',path:'secretary.js',offset:150000}})
  return JSON.stringify({files:[{path:'secretary.js',edits:[{find:'answer=41',replace:'answer=42'}]}]})
 })
 const goal='secretary answer',v=await api({op:'scan',root,goal})
 assert.deepEqual(v.selected,['secretary.js','secretary.test.js']);assert.equal(calls,0)
 assert.throws(()=>inspectFiles({}, {op:'read',path:'../other.js'}))
 const shape={before:{a:'one one two'},edit:['a']}
 for(const edits of [[{find:'one',replace:'x'}],[{find:'two',replace:'x'},{find:'wo',replace:'xx'}]])
  assert.throws(()=>materialize({files:[{path:'a',edits}]},shape))
 const req={op:'start',goal,root,names:v.selected,ids:['a'],previous:'',consent:true,test:true}
 await assert.rejects(api({...req,runner:'npm'}))
 await api(req)
 let job
 for(let i=0;i<250;i++){
  job=(await api({op:'status'})).job
  if(job.status!=='실행 중')break
  await wait(40)
 }
 assert.equal(job.status,'승인 대기',JSON.stringify(job.events))
 assert.equal(calls,3);assert.equal(fs.readFileSync(file,'utf8'),original)
 assert.equal(job.after['secretary.js'],original.replace('=41','=42'))
 assert.equal(job.calls,3);assert(job.checked)
 console.log('PASS automatic scope, 150KB original, search, read, partial edit, ambiguity rejection and real Node verification')
 assert.throws(()=>runnerName('npm run arbitrary'))
 const gate={command:async name=>assert.match(name,/pytest/),signal:new AbortController().signal}
 let options,removed=false
 await isolatedCheck('pytest',root,gate,async(bin,args)=>{options=args;return {stdout:'ok'}},async()=>{removed=true})
 assert(options.includes('--network=none')&&options.includes('--pull=never')&&options.includes('--read-only')&&removed)
 console.log('PASS isolated runner command and cleanup with mock Docker')
}finally{fs.rmSync(home,{recursive:true,force:true,maxRetries:5})}
