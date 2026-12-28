import {projectHub} from '../desktop/app/project-hub.mjs'
import {createServer} from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sessions-'))
try{
 const home=path.join(tmp,'development')
 const [root,b,c]=['a','b','c'].map(name=>{
  const dir=path.join(tmp,name);fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'a.js'),'const n=1');return dir
 })
 const roster=async()=>[{id:'a',name:'fake',config:{model:'mock'},provider:'codex'}]
 const req={op:'start',root,names:['a.js'],ids:['a'],goal:'increment',previous:'',consent:true}
 const gate=Promise.withResolvers()
 const answer=JSON.stringify({files:[{path:'a.js',edits:[{find:'n=1',replace:'n=2'}]}]})
 let calls=0
 const transport=async(url,{body})=>{
  const {id,method,params}=JSON.parse(body)
  if(method==='tools/call'){calls++;assert.equal(params.arguments.n,3)}
  return Response.json({id,result:id===2?{tools:[{name:'add'}]}:id===3?{content:[{type:'text',text:'four'}]}:{}})
 }
 const hub=projectHub(home,roster,()=>gate.promise,{transport})
 const a=hub(req)
 await assert.rejects(hub({...req,slot:'new'}),/같은 폴더/)
 const second=await hub({...req,root:b,slot:'new'})
 assert.equal((await hub({op:'all-live'})).length,2)
 await hub({op:'cancel',id:(await a).job.id})
 assert.equal(await hub({op:'busy'}),true)
 gate.resolve(answer)
 async function until(api,slot,fn){
  for(let i=0;i<200;i++){
   const {job}=await api({op:'status',slot})
   if(fn(job))return job
   await wait(20)
  }
  throw Error(JSON.stringify((await api({op:'status',slot})).job.events))
 }
 await until(hub,second.slot,j=>j.status==='승인 대기')
 const fresh=projectHub(home,roster,async(_,prompt)=>prompt.includes('four')?answer:JSON.stringify({tool:{op:'mcp',name:'add',args:{n:3}}}),{transport})
 assert.equal((await fresh({op:'status'})).job.status,'취소')
 assert.equal((await fresh({op:'status',slot:second.slot})).job.status,'승인 대기')
 assert.equal(fs.readFileSync(path.join(b,'a.js'),'utf8'),'const n=1')
 console.log('PASS concurrent projects, duplicate exclusion, independent cancel and SQLite restart')
 const server={address:'http://127.0.0.1:4111/mcp',name:'demo',enabled:true}
 const save=s=>fresh({op:'mcp-save',root:c,servers:[s],consent:true})
 await save(server)
 const mcp={...server,tool:'add'}
 const plan=()=>fresh({op:'mcp-plan',root:c,...mcp,args:{n:3},consent:true})
 const execute=({nonce})=>fresh({op:'mcp-run',root:c,nonce,consent:true})
 const stale=await plan()
 await save({...server,address:'http://127.0.0.1:4222/mcp'})
 await assert.rejects(execute(stale))
 await save(server)
 const approved=await plan()
 assert.equal((await execute(approved)).text,'four')
 await assert.rejects(execute(approved))
 assert.equal(calls,1)
 const {slot,job}=await fresh({...req,root:c,mcp,slot:'new'})
 const pending=await until(fresh,slot,j=>j.pending?.length)
 const permit={slot,id:job.id,op:'permit',nonce:pending.pending[0].id}
 await assert.rejects(fresh({...permit,choice:'always'}))
 assert.equal(calls,1)
 await fresh({...permit,choice:'once'})
 await until(fresh,slot,j=>j.status==='승인 대기')
 assert.equal(calls,2)
 const backup=fs.mkdtempSync(path.join(tmp,'before-update-'))
 const {verifyBackup}=await import('../desktop/app/update-backups.mjs')
 verifyBackup(tmp,backup)
 const restored=path.join(tmp,'restore');fs.mkdirSync(restored)
 fs.copyFileSync(path.join(backup,'development-project-sessions.sqlite'),path.join(restored,'project-sessions.sqlite'))
 const snapshot=projectHub(restored,roster)
 assert.deepEqual(await snapshot({op:'all-live'}),await fresh({op:'all-live'}))
 console.log('PASS update backup and independent session restore with event history')
 console.log('PASS simulated local MCP exact approval, changed address, replay, AI one-shot and result')
 const methods=[]
 const local=createServer(async(req,res)=>{
  let body=''
  for await(const chunk of req)body+=chunk
  const {id,method}=JSON.parse(body)
  methods.push(method)
  if(id===1)res.setHeader('Mcp-Session-Id','fixture')
  else if(req.headers['mcp-session-id']!=='fixture'){res.writeHead(403);return res.end()}
  if(!id){res.writeHead(202);return res.end()}
  const result=id===2?{tools:[{name:'add'}]}:{content:[{type:'text',text:'local'}]}
  res.end(JSON.stringify({id,result}))
 })
 await new Promise(resolve=>local.listen(0,'127.0.0.1',resolve))
 try{
  const other={...server,address:'http://127.0.0.1:'+local.address().port+'/mcp'}
  await save(other)
  const approval=await snapshot({op:'mcp-save',root:c,servers:[other],consent:true})
  const ticket=await snapshot({op:'mcp-plan',root:c,...approval.servers[0],tool:'add',args:{},consent:true})
  assert.deepEqual(methods,[])
  const run={op:'mcp-run',nonce:ticket.nonce,root:c}
  await assert.rejects(snapshot(run))
  assert.equal((await snapshot({...run,consent:true})).text,'local')
  assert.deepEqual(methods,['initialize','notifications/initialized','tools/list','tools/call'])
  console.log('PASS loopback HTTP MCP session, no request before consent and one tool call')
 }finally{local.closeAllConnections();local.close()}
 hub.close();fresh.close();snapshot.close()
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
