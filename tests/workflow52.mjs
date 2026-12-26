import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
import {secretary} from '../desktop/app/secretary.mjs'
import {research,researchPlan} from '../desktop/app/research.mjs'
import {uploadResult} from '../desktop/app/integrations.mjs'
import {controller} from '../desktop/app/project.mjs'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'workflow52-'))
const main=storage(home),dev=storage(path.join(home,'dev'),'settalk-development')
const api=(op,d)=>office(main.DB,d.ticket?null:'settalk-personal',op,d)
const cmd=(op,d={})=>desk.command({...d,op}),view=()=>cmd('view')
let desk,reads=0
const docs=async()=>{if(!reads++)throw Error('offline');return JSON.stringify({at:new Date().toISOString(),rows:[{url:'https://news.samsung.com/kr/sample-article',text:'source-'+reads}],missing:[]})}
const open=()=>secretary(main,dev,undefined,null,docs)
try{
 desk=open()
 const a=await api('invite',{provider:'codex',name:'writer',role:'개발'})
 await api('enter',{ticket:a.ticket,connector:'codex',chatVersion:1,catalog:[{model:'demo',efforts:['high']}],config:{model:'demo',effort:'high'}})
 const base={scope:0,owner:a.id,planner:a.id,revision:0,model:'',goal:'개발 검토',minutes:15,enabled:false,research:{kind:'news',query:''},saveResult:true,carry:true}
 const run=()=>cmd('individual-run',view().individual[0]).jobs[0]
 const job=()=>view().jobs[0]
 assert.throws(()=>cmd('individual-save',{...base,continuous:true}))
 cmd('individual-save',base)
 assert.equal(run().used,0)
 desk.tick();await sleep(20)
 assert(job().tasks[0].problem&&job().used===0)
 cmd('retry',{id:job().id,index:0,rev:job().rev})
 desk.tick();await sleep(20)
 async function answer(s){
  desk.tick()
  const data={ticket:a.ticket,id:job().tasks[0].call.key,stage:'draft'}
  const q=await api('chat-start',data)
  await api('chat-end',{...data,text:s})
  return q.text
 }
 const plan='[{"office":0,"task":"내용 검토","after":[]}]'
 assert.match(await answer(plan),/source-2/)
 assert.match(await answer('first approved result'),/source-2/)
 assert.equal(job().closed,'실행 완료')
 desk.close();desk=open();desk.tick()
 const j=job()
 assert(fs.readFileSync(j.savedFile,'utf8').includes('first approved result'))
 assert.throws(()=>cmd('result-file',{id:j.id,scope:1}))
 const doc=cmd('result-file',{id:j.id,scope:0})
 const send=async(url,opt)=>{
  assert.equal(new URL(url).hostname,'www.googleapis.com')
  assert(opt.body.includes(doc.text)&&!opt.body.includes('test-token'))
  return Response.json({id:'example',size:Buffer.byteLength(doc.text),sha256Checksum:doc.digest})
 }
 assert.match((await uploadResult(doc,'test-token',send)).url,/example/)
 await assert.rejects(uploadResult(doc,'test-token',async()=>Response.json({id:'example',size:1})))
 fs.writeFileSync(j.savedFile,'changed')
 assert.throws(()=>cmd('result-file',{id:j.id,scope:0,retry:true}))
 assert.equal(fs.readFileSync(j.savedFile,'utf8'),'changed')
 console.log('PASS fresh research, retry without stale data, archive after restart, office scope, no overwrite, Drive checksum')
 cmd('employee-limit',{space:0,owner:a.id,limit:2,previous:0})
 run();desk.tick();await sleep(20)
 assert(job().tasks[0].wait.includes('한도'))
 cmd('employee-limit',{space:0,owner:a.id,limit:0,previous:2})
 const next=await answer(plan)
 assert(next.includes('first approved result')&&next.includes('source-3')&&!next.includes('source-2'))
 console.log('PASS employee limit, resumption and prior result handoff')
 const root=path.join(home,'repo');fs.mkdirSync(root)
 const git=(...args)=>execFileSync('git',args,{cwd:root})
 git('init','-q')
 fs.writeFileSync(path.join(root,'main.js'),'let x=2')
 const files=['main.js','foo.js','bar.js'].map((n,i)=>({path:n,content:'const x='+i+';\n'}))
 const project=controller(path.join(home,'proj'),async()=>[{id:'a',name:'a',config:{model:'demo'}}],async()=>JSON.stringify({files}))
 await project({op:'start',ids:['a'],previous:'',goal:'files',root,names:files.map(x=>x.path),fresh:['foo.js','bar.js'],consent:true})
 let p
 for(let i=0;i<100;i++){p=(await project({op:'status'})).job;if(p.status!=='실행 중')break;await sleep(30)}
 assert.equal(p.status,'승인 대기')
 const {patch}=await project({op:'patch',id:p.id})
 execFileSync('git',['apply','--check','-'],{cwd:root,input:patch})
 await project({op:'apply',id:p.id})
 assert.equal(fs.readFileSync(path.join(root,'bar.js'),'utf8'),files[2].content)
 await project({op:'undo',id:p.id})
 assert.deepEqual(fs.readdirSync(root).sort(),['.git','main.js'])
 console.log('PASS multi-file staging, git apply --check and undo')
 assert.throws(()=>researchPlan('github','https://github.com.invalid/o/r/issues/1'))
 if(process.env.SETTALK_TEST_CHROME){
  const seen=[]
  const mock=async url=>{
   seen.push(url)
   const index=url.endsWith('/kr/')
   return new Response(index?'<a href="https://invalid.example/kr/1234567890">제품</a><a href="/kr/first-article">other</a><a href="/kr/example-article?x=1">제품 테스트</a>':'<main><script>document.body.innerHTML="bad"</script><p>오늘 출시한 제품에 대한 새로운 설명입니다. 브라우저 조사 성공</p></main>',{headers:{'Content-Type':'text/html'}})
  }
  const result=await research({kind:'samsung',query:'제품'},mock,process.env.SETTALK_TEST_CHROME,process.env.SETTALK_TEST_ARGS?JSON.parse(process.env.SETTALK_TEST_ARGS):[])
  assert.match(result,/조사 성공/);assert.deepEqual(seen,['https://news.samsung.com/kr/','https://news.samsung.com/kr/example-article'])
  console.log('PASS Chromium DOM, keyword, origin restriction, scripts blocked, article page')
 }
}finally{desk?.close();main.close();dev.close();fs.rmSync(home,{recursive:true,force:true})}
