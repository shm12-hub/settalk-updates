import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {controller,validate} from '../desktop/app/project.mjs'
import {controls,permissions,cleanLog} from '../desktop/app/project-control.mjs'
import {catalog,discover,normalize,claudeConfig} from '../desktop/app/mcp.mjs'
import {respond,compare} from '../desktop/app/providers/index.mjs'
import {preview} from '../desktop/app/dev-preview.mjs'
import {renderSnapshot} from '../desktop/app/research.mjs'
import {reviewRequest} from '../desktop/app/review-pr.mjs'
import {inspectPrivate} from '../desktop/app/devices.mjs'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-review-'))
try{
 const publicDir='desktop/app/public/'
 for(const file of fs.readdirSync(publicDir).filter(x=>x.endsWith('.js')))assert.doesNotMatch(fs.readFileSync(publicDir+file,'utf8'),/\b(?:prompt|confirm|alert)\s*\(/,file)
 const pc=fs.readFileSync('desktop/app/pc.cjs','utf8')
 assert.match(pc,/'--ephemeral'.*'--sandbox','read-only'/)
 assert.equal(permissions(undefined,false,false),'safe')
 for(const mode of ['edit','ask','auto'])assert.throws(()=>permissions(mode,false,false))
 assert.throws(()=>permissions('edit',true,true))
 assert.throws(()=>permissions('unknown',true,true))
 const state={mode:'ask'},gate=controls(state,()=>{})
 let executed=0
 const task=async()=>{await gate.command('검사');executed++}
 const first=task();await sleep(1)
 const nonce=state.pending[0].id
 gate.action({op:'permit',nonce,choice:'deny'})
 await assert.rejects(first,/거부/)
 assert.equal(executed,0)
 assert.throws(()=>gate.action({op:'permit',nonce,choice:'once'}))
 gate.action({op:'pause'})
 const second=task();await sleep(2);assert.equal(state.pending.length,0)
 gate.action({op:'resume'});await sleep(1)
 gate.action({op:'permit',nonce:state.pending[0].id,choice:'always'})
 await second;await task();assert.equal(executed,2)
 assert(!cleanLog('Authorization: Bearer fake-only').includes('fake-only'))
 console.log('PASS read-only, worktree gate, pause, deny, stale decisions, scoped approval, redaction')
 const terminal={mode:'auto'}
 const checked=await validate({'a.test.mjs':"import test from 'node:test'; test('mock',()=>{})"},true,controls(terminal,()=>{}))
 assert(checked.pass,checked.report)
 assert(terminal.stream.some(e=>['PTY','stdout'].includes(e.kind)&&e.text.includes('# pass 1')))
 console.log('PASS bounded live terminal output for selected test')
 const root=path.join(home,'repo');fs.mkdirSync(root)
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
 git('init','-q');fs.writeFileSync(path.join(root,'a.js'),'const unchanged=1')
 git('add','a.js');git('-c','user.email=mock@example.invalid','-c','user.name=mock','commit','-qm','base')
 const base=git('rev-parse','HEAD')
 const team=['lead','worker'].map(id=>({id,name:id,provider:'codex',config:{model:'demo',effort:'high'}}))
 let calls=0,steered=false
 const api=controller(home,async()=>team,async(a,msg,probe,hooks)=>{
  calls++;hooks.log('답변','password=fake-secret-12345')
  if(msg.includes('추가 지시 모의'))steered=true
  if(msg.includes('인덱스는'))return JSON.stringify({tasks:[{index:0,task:'edit'}]})
  return JSON.stringify({files:[{path:'a.js',content:'const changed=2'}]})
 })
 async function waitFor(fn){
  for(let i=0;i<400;i++){
   const j=(await api({op:'status'})).job
   if(fn(j))return j
   await sleep(40)
  }
  throw Error(JSON.stringify((await api({op:'status'})).job.events))
 }
 const start={op:'start',goal:'mock',ids:['lead','worker'],root,names:['a.js'],swarm:true,mode:'ask',consent:true,previous:''}
 await assert.rejects(api({...start,swarm:false}))
 const {job}=await api(start)
 await waitFor(j=>j.pending?.length)
 assert(!JSON.stringify(await api({op:'live'})).includes('fake-secret'))
 await api({op:'permit',id:job.id,choice:'deny',nonce:job.pending[0].id})
 await waitFor(j=>j.status==='실패')
 assert.equal(git('branch','--list','settalk/*'),'')
 assert.equal(job.stream.filter(e=>e.kind==='명령').length,0)
 const next=(await api({...start,previous:job.id})).job
 await waitFor(j=>j.pending?.length)
 await api({op:'steer',id:next.id,text:'추가 지시 모의'})
 await api({op:'permit',id:next.id,choice:'always',nonce:next.pending[0].id})
 await waitFor(j=>j.status==='승인 대기')
 assert(steered);assert.equal(git('rev-parse','HEAD'),base)
 assert.equal(fs.readFileSync(path.join(root,'a.js'),'utf8'),'const unchanged=1')
 await api({op:'cancel',id:next.id})
 const third=(await api({...start,previous:next.id})).job
 await waitFor(j=>j.pending?.length)
 await api({op:'cancel',id:third.id});const last=calls;await sleep(150)
 const again=controller(home,async()=>team,async()=>calls++)
 assert.equal((await again({op:'status'})).job.status,'취소');assert.equal(calls,last)
 console.log('PASS real isolated repository, denial before command, steering, original retained, cancellation and restart')
 const request=async(url,o)=>{
  assert.equal(o.redirect,'error')
  if(url.endsWith('/mcp')){
   const {method,id}=JSON.parse(o.body)
   return Response.json({id,jsonrpc:'2.0',result:method==='tools/list'?{tools:[{name:'demo'}]}:{}})
  }
  assert(/^http:\/\/127\.0\.0\.1:(11434|1234)\//.test(url))
  return Response.json({choices:[{message:{content:'local result'}}]})
 }
 const fake={run:async(name,args)=>{assert(args.includes('demo'));return name},request}
 for(const provider of ['claude','gemini','opencode'])assert.equal(await respond({provider,model:'demo'},'mock',fake),provider)
 const pair=await compare(['studio','ollama'].map(provider=>({provider,model:'demo'})),'mock',fake)
 assert(pair.every(x=>x.text==='local result'))
 const server={name:'dev',address:'http://127.0.0.1:3123/mcp',enabled:true}
 catalog(home,root,[server]);assert.deepEqual(catalog(home,root),[server]);assert.deepEqual(catalog(home,root+'-other'),[])
 assert.deepEqual(await discover(server,request),['demo'])
 await assert.rejects(discover(server,async()=>new Response(null,{status:403})),/권한/)
 const partial=await compare(['studio','ollama'].map(provider=>({provider,model:'demo'})),'mock',{request:async(url,o)=>url.includes(':1234/')?new Response(null,{status:429}):request(url,o)})
 assert.match(partial[0].error,/한도/);assert.equal(partial[1].text,'local result')
 assert.deepEqual(await discover(server,async(url,o)=>{
  const {id}=JSON.parse(o.body)
  if(!id)return new Response(null,{status:202})
  return new Response(': ping\n\ndata: '+JSON.stringify({id,result:{tools:[{name:'demo'}]}})+'\n\n',{headers:{'Content-Type':'text/event-stream'}})
 }),['demo'])
 const mcp=claudeConfig([server,{...server,name:'off',enabled:false}])
 assert.equal(await respond({provider:'claude',model:'demo'},'mock',{mcp,run:async(name,args,cwdPrompt,cwd)=>{
  assert(args.includes('--strict-mcp-config'))
  const config=JSON.parse(fs.readFileSync(path.join(cwd,'mcp.json')))
  assert.deepEqual(Object.keys(config.mcpServers),['dev'])
  return 'ok'
 }}),'ok')
 for(const address of ['http://192.168.1.2:3000/mcp','http://127.0.0.1:39178/mcp','cmd.exe','mcp-server-foo --unsafe'])assert.throws(()=>normalize({...server,address}))
 await assert.rejects(discover({...server,enabled:false},request))
 console.log('PASS five mock providers, racing, scoped MCP catalog, initialization, discovery and blocks')
 const sha='a'.repeat(40),branch='settalk/review-123',plan={branchInfo:{branch,commit:sha,count:1}}
 const actions=[]
 const mockGit=async(dir,...args)=>{
  actions.push(args[0])
  return args[0]==='remote'?'https://github.com/example/mock.git':sha
 }
 const mockGH=async args=>args[1]==='list'?'[]':'https://github.com/example/mock/pull/1'
 const opts={op:'pr-create',repo:'example/mock',commit:sha}
 await assert.rejects(reviewRequest(plan,opts,mockGit,mockGH));assert(!actions.includes('-c'))
 const pr=await reviewRequest(plan,{...opts,consent:true},mockGit,mockGH)
 assert.equal(pr.url,'https://github.com/example/mock/pull/1')
 assert.equal(actions.filter(a=>a==='-c').length,1)
 const ci={...opts,op:'ci-log'}
 await assert.rejects(reviewRequest(plan,ci,mockGit,mockGH))
 await assert.rejects(reviewRequest(plan,{...ci,repo:'wrong/repo',consent:true},mockGit,mockGH))
 const ciCalls=[]
 const failure=await reviewRequest(plan,{...ci,consent:true},mockGit,async args=>{
  ciCalls.push(args.slice(0,2).join(' '))
  return args[1]==='list'?'[{"databaseId":42}]':'fixture failure'
 })
 assert.deepEqual(ciCalls,['run list','run view']);assert.match(failure.text,/fixture failure/)
 const prior=await reviewRequest(plan,{...opts,consent:true},mockGit,async()=>JSON.stringify([{url:pr.url,headRefOid:sha}]))
 assert.equal(prior.url,pr.url);assert.equal(actions.filter(a=>a==='-c').length,1)
 const input={port:3511,width:390,consent:true}
 for(const port of [39178,39179,18443,0,'3000',65536])await assert.rejects(preview({...input,port},()=>assert.fail()))
 await assert.rejects(preview(input,async()=>Response.redirect('http://example.invalid/')))
 if(process.env.SETTALK_TEST_CHROME){
  const image=await preview(input,async(url,opts)=>{
   assert.equal(url,'http://127.0.0.1:3511/');assert.equal(opts.redirect,'error')
   return new Response('<style>body{width:640px}</style><script>document.body.style.width="10px"</script>',{headers:{'Content-Type':'text/html'}})
  },(html,width)=>renderSnapshot(html,width,process.env.SETTALK_TEST_CHROME,JSON.parse(process.env.SETTALK_TEST_ARGS||'[]')))
  assert(image.overflow>=250&&image.png.startsWith('iVBOR'))
 }
 const host='test.example.ts.net:18443',origin='https://'+host
 for(const exposed of [true,false]){
  const audit=await inspectPrivate(origin,async args=>JSON.stringify(args[0]==='status'?{Version:'1.106.3',BackendState:'Running',Self:{DNSName:'test.example.ts.net.'}}:{AllowFunnel:{[host]:exposed},TCP:{18443:{HTTPS:true}},Web:{[host]:{Handlers:{'/':{Proxy:'http://127.0.0.1:39179'}}}}}))
  assert.equal(audit.safe,!exposed)
 }
 console.log('PASS simulated PR approval, restricted local preview, private network audit')
}finally{fs.rmSync(home,{recursive:true,force:true,maxRetries:5})}
