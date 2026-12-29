import {projectHub} from '../desktop/app/project-hub.mjs'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'worktree-'))
const home=path.join(tmp,'home'),root=path.join(tmp,'repo')
fs.mkdirSync(root)
const git=(...args)=>execFileSync('git',['-c','core.autocrlf=false','-c','user.name=test','-c','user.email=test@localhost',...args],{cwd:root,encoding:'utf8'})
const file=path.join(root,'a.js')
let hub
try{
 git('init','-q');fs.writeFileSync(file,'const n=1\n');git('add','a.js');git('commit','-qm','base')
 const roster=async()=>[{id:'a',name:'fake',config:{model:'mock'},provider:'codex'}]
 const req={op:'start',root,names:['a.js'],ids:['a'],goal:'increment',previous:'',consent:true,worktreeMode:true}
 const gate=Promise.withResolvers()
 let calls=0
 hub=projectHub(home,roster,async()=>{
  await gate.promise
  return JSON.stringify({files:[{path:'a.js',content:++calls===1?'const n=;':'const n=2\n'}]})
 })
 const [a,b]=await Promise.all([hub(req),hub({...req,slot:'new'})])
 assert.notEqual(a.job.slotTree.branch,b.job.slotTree.branch)
 gate.resolve()
 async function ready(slot){
  for(let n=0;n<200;n++){
   const {job}=await hub({op:'status',slot})
   if(job.pending?.length)await hub({slot,id:job.id,op:'permit',nonce:job.pending[0].id,choice:'once'})
   if(job.status!=='실행 중'){assert.equal(job.status,'승인 대기',job.events.join(' / '));return job}
   await wait(50)
  }
  assert.fail('timeout')
 }
 const one=await ready(a.slot),two=await ready(b.slot)
 assert.equal(one.healAttempts+two.healAttempts,1)
 await assert.rejects(hub({op:'revise',slot:a.slot,id:one.id,consent:true,lineComments:[{path:'../bad'}]}))
 const fork=await hub({op:'fork',slot:b.slot,id:two.id,index:0,consent:true})
 await ready(fork.slot)
 await hub({op:'cancel',slot:fork.slot,id:fork.job.id})
 await hub({op:'apply',slot:a.slot,id:one.id})
 await assert.rejects(hub({op:'apply',slot:b.slot,id:two.id}))
 assert.equal(fs.readFileSync(file,'utf8'),'const n=2\n')
 assert.equal(git('diff','--cached'),'')
 await hub({op:'cancel',slot:b.slot,id:two.id})
 assert.equal(git('worktree','list','--porcelain').split('worktree ').length,2)
 console.log('PASS simultaneous slots, bounded healing, fork, conflict rejection and cleanup')
}finally{hub?.close();fs.rmSync(tmp,{force:true,recursive:true,maxRetries:4})}
