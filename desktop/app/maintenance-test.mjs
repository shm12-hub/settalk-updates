import assert from 'node:assert/strict'
import {maintenance,findings} from './maintenance.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-maint-')),origin=path.join(tmp,'origin'),home=path.join(tmp,'home')
const root=path.join(origin,'desktop/app')
const git=(...args)=>execFileSync('git',args,{cwd:origin,encoding:'utf8',windowsHide:true}).trim()
fs.mkdirSync(root,{recursive:true})
fs.writeFileSync(path.join(root,'sync-policy.mjs'),'export const delay=1\n')
fs.mkdirSync(path.join(root,'mobile'));for(const n of ['sync.mjs','mobile/net.mjs'])fs.writeFileSync(path.join(root,n),'export const ok=true\n')
git('init','-q','-b','main')
git('add','.')
git('-c','user.name=Mock','-c','user.email=mock@example.invalid','commit','-qm','baseline')
const original=git('rev-parse','HEAD')
const members=['a','b'].map(id=>({id,name:id,config:{model:'test'}}))
const time=Date.now(),events=[{name:'동기화 재시도',at:time,count:4}]
let mode='fix',calls=0,seen=[],tool
const opts={home,root,remote:origin,roster:async()=>members,clock:()=>time,events:()=>events,
 ask:async(a,msg,review)=>{
  calls++
  if(review){
   seen.push(msg);assert.equal(a.id,'b')
   return JSON.stringify({pass:mode!=='reject'&&seen.length!==1,reason:'독립 검토 완료'})
  }
  assert.equal(a.id,'a')
  return JSON.stringify({edits:[{file:mode==='escape'?'../bad.js':'sync-policy.mjs',find:'delay=1',replace:mode==='syntax'?'delay=@':'delay=2'},...msg.includes('new.js')?[{file:'new.js',find:'',replace:'export const ok=true\n'}]:[]]})
 }}
const start={op:'start',files:['sync-policy.mjs'],writer:'a',reviewer:'b',goal:'대기 시간 변경',consent:true}
async function finish(){
 for(let n=0;n<500;n++){
  if(!tool.busy())return (await tool.command({op:'view'})).job
  await wait(30)
 }
 throw Error('timeout')
}
try{
 assert.equal(findings([...events,{name:'동기화 복구',at:time+1,count:1}],time+1).length,0)
 tool=maintenance(opts)
 assert((await tool.command({...start,op:'readiness'})).checks.every(x=>x.ok))
 assert(!(await tool.command({...start,op:'readiness',writer:start.reviewer})).checks.every(x=>x.ok))
 console.log('PASS maintenance readiness, Git and separate reviewers')
 for(const bad of [{reviewer:'a'},{consent:false},{fresh:'../a.js'},{fresh:'boot.mjs'},{files:['server.mjs']}]){
  await assert.rejects(tool.command({...start,...bad}))
 }
 await tool.command({...start,fresh:'new.js'})
 await assert.rejects(tool.command(start))
 let j=await finish()
 assert.equal(j.status,'승인 대기',j.note)
 assert.equal(j.calls,4)
 assert(!seen.at(-1).includes('독립 검토 완료'))
 assert.match(j.diff,/new.js/)
 assert.equal(git('branch','--list','maintenance/*'),'')
 const ref={id:j.id,commit:j.commit}
 const countBefore=calls
 assert((await tool.command({op:'recheck',...ref})).ok)
 assert.equal(calls,countBefore)
 console.log('PASS candidate revalidation without AI')
 assert.deepEqual(await tool.command({op:'audit',...ref}),{published:false,unchanged:true,changed:2,installed:[]})
 await assert.rejects(tool.command({op:'publish',...ref}))
 await assert.rejects(tool.command({op:'publish',...ref,confirm:true,commit:original}))
 tool.close();tool=maintenance(opts)
 await tool.command({op:'publish',...ref,confirm:true})
 assert((await tool.command({op:'audit',...ref})).published)
 console.log('PASS remote commit and installed source comparison')
 assert.equal(git('show',j.branch+':desktop/app/new.js'),'export const ok=true')
 assert.equal(git('rev-parse','main'),original)
 assert.equal(git('diff','HEAD'),'')
 console.log('PASS maintenance isolated production, independent revision, new code, approval and remote branch')
 await tool.command({...start,reserve:true})
 j=await finish()
 assert(j.reserved&&j.status==='승인 대기',j.note)
 assert.equal(git('rev-parse',j.branch),original)
 await tool.command({op:'publish',id:j.id,commit:j.commit,confirm:true})
 assert.equal(git('rev-parse',j.branch),j.commit)
 assert.equal(git('rev-parse','main'),original)
 await tool.command({...start,reserve:true})
 j=await finish()
 git('update-ref','refs/heads/'+j.branch,ref.commit)
 await assert.rejects(tool.command({op:'publish',id:j.id,commit:j.commit,confirm:true}),/바뀌/)
 assert.equal(git('rev-parse',j.branch),ref.commit)
 await tool.command({op:'dismiss',id:j.id,commit:j.commit})
 console.log('PASS automatic remote branch reservation, scoped approval, remote drift protection')
 for(mode of ['syntax','escape','reject']){
  await tool.command(start);j=await finish()
  assert.equal(j.status,'실패');assert(!j.commit)
 }
 mode='fix'
 await tool.command({...start,op:'auto',enabled:true})
 await tool.poll();j=await finish()
 assert(j.automatic&&j.status==='승인 대기',j.note)
 await tool.command({op:'rollback',id:j.id,commit:j.commit})
 const local=path.join(home,'maintenance',j.id)
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:local,encoding:'utf8'}).trim(),original)
 const count=calls
 tool.close();tool=maintenance(opts);await tool.poll()
 assert.equal(calls,count)
 assert.equal((await tool.command({op:'view'})).job.status,'복구 완료')
 await tool.command(start)
 j=(await tool.command({op:'view'})).job
 await tool.command({op:'cancel',id:j.id})
 assert.equal((await finish()).status,'취소')
 console.log('PASS syntax and scope rejection, capped retries, diagnostics, restart deduplication, rollback, cancellation')
}finally{tool?.close();fs.rmSync(tmp,{recursive:true,force:true})}
