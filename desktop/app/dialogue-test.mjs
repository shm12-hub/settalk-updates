import {dialogue} from './dialogue.mjs'
import {controller} from './project.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dialogs-'))
const roster=['first','second'].map((id,i)=>({name:id,id,provider:'codex',role:'tester',config:{model:'demo-'+i,effort:'low'},catalog:[{model:'demo-0',efforts:['low']},{model:'demo-1',efforts:['low']}]}))
const pair=roster.map(({id,config})=>({id,model:config.model}))
const get=async()=>roster
let fail=true
const ask=async(a,p)=>{
 if(p.includes('그 문자열 뒤에')){
  if(fail){fail=false;return 'bad'}
  const m=p.match(/문자열은 (\w+).*\/(\w+)/)
  return m[1]+'/'+m[2]
 }
 if(p.includes('다음 줄'))return p.split('\n')[1]
 return p.split(' ').at(-1)
}
let api=dialogue(dir,get,ask)
const start={op:'start',goal:'probe',consent:true,previous:'',probe:true,pair}
const done=async()=>{for(let i=0;i<100;i++){const s=await api({op:'status'});if(!s.running)return s.job;await wait(10)}throw Error('timeout')}
try{
 await assert.rejects(api({...start,pair:[pair[0],{id:'second',model:'demo-0'}]}))
 await api(start)
 const j=await done()
 assert.equal(j.status,'중단됨');assert.equal(j.turns.length,1)
 api=dialogue(dir,get,ask)
 await api({op:'retry',id:j.id,consent:true})
 const final=await done()
 assert.equal(final.status,'왕복 확인 완료');assert.equal(final.calls,4)
 assert.equal(final.turns[2].text,final.turns[1].text)
 await api({op:'clear',id:final.id})
 api=dialogue(dir,get,async(a,p)=>p.includes('첫 줄은')?'[보완]\nstill pending':'notes')
 await api({...start,probe:false})
 const held=await done()
 assert.equal(held.status,'추가 검토 필요');assert.equal(held.calls,6)
 const file=path.join(dir,'x.js')
 fs.writeFileSync(file,'let a=1')
 const project=controller(dir,get,async(a,p)=>{
  if(p.includes('인덱스는'))return '{"tasks":[{"index":0,"task":"test"}]}'
  if(p.includes('실무 의견을 대조'))return '{"files":[{"path":"x.js","content":"let a=2"}]}'
  if(p.includes('독립 검토'))return '{"pass":true,"reason":"OK"}'
  return 'OK'
 })
 const spec={op:'start',goal:'edit',consent:true,root:dir,previous:'',ids:['first','second'],names:['x.js'],strict:true,review:true}
 roster[1].config.model='demo-0'
 await assert.rejects(project(spec),/다른 모델/)
 roster[1].config.model='demo-1'
 await project(spec)
 const deadline=Date.now()+5000
 let {job}=await project({op:'status'})
 while(job.status==='실행 중'&&Date.now()<deadline){await wait(20);({job}=await project({op:'status'}))}
 assert.equal(job.status,'승인 대기')
 assert.equal(job.reviews[0].model,'demo-1')
 console.log('PASS strict model separation, nonce roundtrip, mismatch stop, resume, no false approval, independent project review')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
