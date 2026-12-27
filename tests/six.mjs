import {secretary} from '../desktop/app/secretary.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import pc from '../desktop/app/pc.cjs'
import {controller} from '../desktop/app/project.mjs'
import {validate} from '../desktop/app/validation.mjs'
import {storage} from '../desktop/app/server.mjs'
import {snapshotTo} from '../desktop/app/snapshots.mjs'
import {verifyBackup} from '../desktop/app/update-backups.mjs'
import {DatabaseSync} from 'node:sqlite'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk6-'))
try{
 const a={id:'a',provider:'codex'},b={...a,id:'b'}
 pc.activeSeats.set('a',a);pc.activeSeats.set('b',b)
 const release=await pc.acquire(a),pending=pc.acquire(a)
 const slot=await Promise.race([pc.acquire(b),sleep(150).then(()=>null)])
 assert.ok(slot);slot();release();(await pending)()
 pc.activeSeats.clear()
 console.log('PASS no idle slot blocked behind duplicate worker')
 const env=storage(path.join(dir,"atom")),desk=secretary(env,null),id=crypto.randomUUID()
 try{
  assert.equal(env.DB.officeDesk.commitChat(id,"demo","{}",99),false)
  assert.ok(!desk.command({op:"view"}).jobs.some(j=>j.id===id))
  console.log("PASS stale chat cannot leave an orphan assignment")
 }finally{desk.close();env.close()}
 const store=storage(path.join(dir,'development'),'settalk-development')
 try{
 for(const lead of [true,false]){
  const steps=['plan','work','review','final','audit','final','audit','final','audit','final','audit'].map((type,index)=>({label:type,type:lead||index>3?type:undefined,owner:type==='audit'?'b':'a',source:index-1}))
  const data={team:[],jobs:[],log:[],huddle:[],title:'demo',devOffice:true,development:{id:'x',goal:'g',lead:lead?'a':'',steps,index:10}}
  validate(data,true)
  if(lead)store.restore({room:store.officeKey.slice(0,10).toUpperCase(),format:'settalk-personal-v1',data})
  steps[4].source=5
  assert.throws(()=>validate(data,true))
 }
 assert.equal(store.readOffice().development.steps.length,11)
 }finally{store.close()}
 const backup=fs.mkdtempSync(path.join(dir,'before-update-'))
 const db=new DatabaseSync(path.join(dir,'development','office.sqlite'))
 snapshotTo(db,path.join(backup,'development.sqlite'));db.close()
 const extra=path.join(dir,'offices','a'.repeat(24));fs.mkdirSync(extra,{recursive:true})
 for(const f of ['office.sqlite','orchestration.sqlite'])new DatabaseSync(path.join(extra,f)).close()
 verifyBackup(dir,backup)
 assert.equal(fs.readdirSync(backup).length,3)
 console.log('PASS audit rounds restored, broken reference rejected, old launcher extra office snapshot')
 const root=path.join(dir,'repo');fs.mkdirSync(root)
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
 git('init','-q')
 const edit=['a.js','b.js']
 for(const n of [...edit,'mine.js'])fs.writeFileSync(path.join(root,n),'const x=1')
 git('add','.');git('-c','user.name=test','-c','user.email=dev@example.invalid','commit','-qm','test')
 fs.writeFileSync(path.join(root,'mine.js'),'const m=2');git('add','mine.js')
 const team=['lead','a','b'].map(id=>({id,name:id,config:{model:'demo',effort:'high'}}))
 const files=edit.map((name,i)=>({path:name,content:'const x='+(i+2)}))
 const api=controller(dir,async()=>team,async(a,msg)=>JSON.stringify(msg.includes('인덱스는')?{tasks:[{index:0,task:'one'},{index:1,task:'two'}]}:{files:a.id==='lead'?files:files.filter(f=>f.path===a.id+'.js')}))
 await api({op:'start',goal:'demo',ids:team.map(a=>a.id),previous:'',names:edit,root,consent:true,swarm:true})
 let j
 for(let i=0;i<400;i++){await sleep(50);j=(await api({op:'status'})).job;if(j.status!=='실행 중')break}
 assert.equal(j.status,'승인 대기',JSON.stringify(j.events))
 assert(j.tasks.every(t=>t.candidate.patch.includes('const x=')))
 const merged=await api({op:'branch',id:j.id,consent:true})
 assert.equal(git('rev-list','--parents','-1',merged.commit).split(' ').length,4)
 assert.equal(git('diff','--cached','--name-only'),'mine.js')
 assert.equal(git('worktree','list','--porcelain').match(/^worktree /gm).length,1)
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const x=1')
 console.log('PASS two isolated worktrees, worker diffs, reviewed three-parent local merge, original staging preserved')
}finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
{
 const {boundedBody}=await import('../web/worker/request-body.js')
 const req=()=>new Request('https://example.invalid',{method:'POST',body:new ReadableStream({start(c){
  for(const chunk of ['가','나'])c.enqueue(new TextEncoder().encode(chunk))
  c.close()
 }}),duplex:'half'})
 assert.equal(await (await boundedBody(req(),6)).text(),'가나')
 await assert.rejects(boundedBody(req(),5),/크기/)
 console.log('PASS chunked upload enforces byte limit without Content-Length')
}
