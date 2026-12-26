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
 const oldNow=Date.now,day=view().usage
 try{
  Date.now=()=>oldNow()+86400000
  assert.equal(view().usage.used,0)
  assert.equal(view().usage.history.at(-1).used,day.used)
  Date.now=()=>oldNow()+32*86400000
  assert.equal(view().usage.history.length,0)
 }finally{Date.now=oldNow}
 console.log('PASS daily roll-over and 30-day summary expiry')
 const root=path.join(home,'repo');fs.mkdirSync(root)
 const git=(...args)=>execFileSync('git',args,{cwd:root})
 git('init','-q')
 fs.writeFileSync(path.join(root,'main.js'),'let x=2')
 git('add','main.js')
 git('-c','user.name=QA','-c','user.email=qa@localhost','commit','-qm','baseline')
 const original=git('rev-parse','HEAD').toString()
 fs.writeFileSync(path.join(root,'pending.md'),'unrelated')
 git('add','pending.md')
 const files=['main.js','foo.js','bar.js'].map((n,i)=>({path:n,content:'const x='+i+';\n'}))
 const project=controller(path.join(home,'proj'),async()=>[{id:'a',name:'a',config:{model:'demo'}}],async()=>JSON.stringify({files}))
 await project({op:'start',ids:['a'],previous:'',goal:'files',root,names:files.map(x=>x.path),fresh:['foo.js','bar.js'],consent:true})
 let p
 for(let i=0;i<100;i++){p=(await project({op:'status'})).job;if(p.status!=='실행 중')break;await sleep(30)}
 assert.equal(p.status,'승인 대기')
 const inspect=()=>project({op:'conflicts',id:p.id})
 assert.deepEqual(await inspect(),{count:3,conflicts:[]})
 fs.writeFileSync(path.join(root,'main.js'),'let x=3')
 assert.deepEqual((await inspect()).conflicts,['main.js'])
 fs.writeFileSync(path.join(root,'main.js'),'let x=2')
 const branch={op:'branch',id:p.id,consent:true}
 await assert.rejects(project({...branch,consent:false}))
 const review=await project(branch)
 assert.equal(git('show',review.branch+':foo.js').toString(),files[1].content)
 assert.equal(git('rev-parse','HEAD').toString(),original)
 assert.equal(git('diff','--cached','--name-only').toString().trim(),'pending.md')
 assert(!git('ls-tree','--name-only',review.branch).toString().includes('pending.md'))
 await assert.rejects(project(branch))
 git('reset','-q','--','pending.md');fs.unlinkSync(path.join(root,'pending.md'))
 console.log('PASS isolated Git index, staged work preserved, branch, duplicate rejection')
 const {patch}=await project({op:'patch',id:p.id})
 execFileSync('git',['apply','--check','-'],{cwd:root,input:patch})
 await project({op:'apply',id:p.id})
 assert.equal(fs.readFileSync(path.join(root,'bar.js'),'utf8'),files[2].content)
 await project({op:'undo',id:p.id})
 assert.deepEqual(fs.readdirSync(root).sort(),['.git','main.js'])
 console.log('PASS multi-file staging, git apply --check and undo')
 assert.throws(()=>researchPlan('github','https://github.com.invalid/o/r/issues/1'))
 for(const kind of ['actions','releases']){
  const url='https://github.com/demo/app/'+kind
  const payload=kind==='actions'?{workflow_runs:[{name:'build',conclusion:'success'}]}:[{tag_name:'v3',body:'release'}]
  const out=await research({kind:'github',query:url},async target=>{
   assert(target.startsWith('https://api.github.com/repos/demo/app/'+kind))
   return Response.json(payload)
  })
  assert(out.includes(kind==='actions'?'success':'v3'))
 }
 assert.throws(()=>researchPlan('news','',{pages:4}))
 console.log('PASS GitHub Actions and releases, conflict inspection')
 if(process.env.SETTALK_TEST_CHROME){
  const seen=[]
  const mock=async url=>{
   seen.push(url)
   const index=url.endsWith('/kr/')
   return new Response(index?'<a href="https://invalid.example/kr/1234567890">제품</a><a href="/kr/first-article">other</a><a href="/kr/example-article?x=1">제품 테스트</a>':'<main><script>document.body.innerHTML="bad"</script><p>오늘 출시한 제품에 대한 새로운 설명입니다. 브라우저 조사 성공</p></main>',{headers:{'Content-Type':'text/html'}})
  }
  const result=await research({kind:'samsung',query:'제품'},mock,process.env.SETTALK_TEST_CHROME,process.env.SETTALK_TEST_ARGS?JSON.parse(process.env.SETTALK_TEST_ARGS):[])
  assert.match(result,/조사 성공/);assert.deepEqual(seen,['https://news.samsung.com/kr/','https://news.samsung.com/kr/example-article'])
  const multi=await research({kind:'samsung',query:'제품,출시',pages:2},async url=>url.endsWith('/kr/')?new Response('<a href="/kr/other-article">제품</a><a href="/kr/first-article">제품 출시</a><a href="/kr/first-article?q=2">제품 출시</a>',{headers:{'Content-Type':'text/html'}}):mock(url),process.env.SETTALK_TEST_CHROME,JSON.parse(process.env.SETTALK_TEST_ARGS||'[]'))
  assert.deepEqual(JSON.parse(multi).rows.map(r=>r.title),['제품 출시','제품'])
  const trail=[]
  const deep=await research({kind:'samsung',query:'신제품',deep:true},async url=>{
   trail.push(url)
   const html=url.endsWith('/kr/')?'<a href="/kr/page/2/" rel="next">다음</a>':url.endsWith('2/')?'<a href="https://invalid.example/" rel="next">다음</a><a href="/kr/more-article">신제품</a>':'<div class="entry-content"><p>긴 본문입니다. 다른 페이지에서 찾은 기사입니다.</p></div>'
   return new Response(html,{headers:{'Content-Type':'text/html'}})
  },process.env.SETTALK_TEST_CHROME,JSON.parse(process.env.SETTALK_TEST_ARGS||'[]'))
  assert.equal(JSON.parse(deep).visits,3);assert(trail.every(u=>u.startsWith('https://news.samsung.com/kr/')))
  console.log('PASS bounded pagination, fallback extraction and external link rejection')
  console.log('PASS Chromium DOM, keyword, origin restriction, scripts blocked, article page')
 }
 await answer('done')
 cmd('individual-save',{...base,revision:view().individual[0].revision,research:{kind:'news',retry:true,changes:true}})
 reads=0
 run();desk.tick();await sleep(25)
 assert.equal(job().used,0);assert.equal(job().readAttempts,1)
 desk.close();desk=open();desk.tick();await sleep(25)
 assert.equal(reads,1)
 try{
  Date.now=()=>oldNow()+61000
  await api('enter',{ticket:a.ticket,connector:'codex',chatVersion:1,catalog:[{model:'demo',efforts:['high']}],config:{model:'demo',effort:'high'}})
  desk.tick();await sleep(25)
  assert.equal(reads,2);assert.equal(job().used,1)
 }finally{Date.now=oldNow}
 await answer(plan);await answer('checked')
 desk.close();desk=open()
 reads=1;run();desk.tick();await sleep(35)
 assert.equal(job().closed,'변경 없음')
 assert.equal(job().used,0)
 run();desk.tick();await sleep(35)
 assert.equal(job().used,1)
 console.log('PASS unchanged source skip and automatic restart on change')
 console.log('PASS persistent research backoff, no duplicate assignment after restart')
}finally{desk?.close();main.close();dev.close();fs.rmSync(home,{recursive:true,force:true})}
