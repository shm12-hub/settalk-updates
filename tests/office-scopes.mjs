import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {Readable} from 'node:stream'
import {create,storage} from '../desktop/app/server.mjs'
const base=fs.mkdtempSync(path.join(os.tmpdir(),'scopes-'))
let server,main,dev,id=''
function start(){
 main=storage(base)
 dev=storage(path.join(base,'development'),'settalk-development')
 server=create(main,'session',()=>{},dev)
}
function stop(){server.emit('close');main.close();dev.close()}
async function call(op,data={},key=id){
 if(op==='board'&&!data.ticket)data.expectedOffice=(await call('state')).officeCode
 const session=data.ticket?{}:{'x-office':'session','x-settalk-space':'development',...(key?{'x-settalk-office':key}:{})}
 const origin='http://127.0.0.1:39178'
 const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(data))]),{url:op.startsWith('/')?op:'/api/'+op,method:'POST',headers:{host:origin.slice(7),origin,'content-type':'application/json',...session}})
 return new Promise((resolve,reject)=>server.emit('request',req,{setHeader(){},writeHead(n){this.n=n},end(b){const v=JSON.parse(String(b));if(this.n!==200||v.error)reject(Error(op+' '+JSON.stringify(v)));else resolve(v)}}))
}
try{
 start()
 const original=await call('state')
 const mt=await call('/local/maintenance',{op:'view'})
 assert(mt.files.includes('sync.mjs')&&!mt.files.includes('server.mjs')&&!mt.auto)
 await call('/local/ui-event',{code:'ui',message:'discard this data'})
 assert(!JSON.stringify(await call('/local/maintenance',{op:'view'})).includes('discard this data'))
 id=(await call('/local/add-office',{name:'실험실'})).id
 await assert.rejects(call('state',{},'unknown'))
 await assert.rejects(call('/local/maintenance',{op:'view'}))
 assert.notEqual((await call('state')).officeCode,original.officeCode)
 await call('/local/secretary',{op:'policy',harness:'전사원칙',checklist:'합격기준',policyVersion:0})
 assert.equal((await call('/local/secretary',{op:'view'},'')).harness,'전사원칙')
 await call('board',{action:'area-names',version:0,names:{10:'연구팀',11:'검증팀'}})
 for(const [version,level,guide] of [[1,0,'사무실원칙'],[2,10,'연구원칙'],[3,11,'검증원칙']]){
  const data={action:'scope-guide',version,scope:level?'room':'office',level,guide}
  await call('board',data)
  await assert.rejects(call('board',data))
 }
 const a=await call('invite',{name:'테라',role:'담당',provider:'codex',level:10})
 await call('enter',{ticket:a.ticket,connector:'codex',chatVersion:1,config:{model:'fake-model',effort:'high'},catalog:[{model:'fake-model',efforts:['high']}]})
 await assert.rejects(call('board',{ticket:a.ticket,action:'scope-guide',scope:'office',version:4,guide:'위조'}))
 await call('board',{action:'guide',id:a.id,rank:'직원',staffVersion:(await call('state')).staffVersion,guide:'개인원칙'})
 for(const n of [10,11]){
  if(n===11)await call('board',{action:'place',id:a.id,parent:'',level:n,staffVersion:(await call('state')).staffVersion})
  assert.equal((await call('state')).team[0].level,n)
  const ref={id:(await call('send',{text:'@테라 요청'+n})).id,ticket:a.ticket,stage:'draft'}
  const {text}=await call('chat-start',ref)
  for(const word of ['전사원칙','사무실원칙','개인원칙','합격기준',n===10?'연구원칙':'검증원칙'])assert(text.includes(word),word)
  assert(!text.includes(n===10?'검증원칙':'연구원칙'))
  await call('chat-end',{...ref,text:'완료'})
 }
 assert.equal((await call('state',{},'')).team.length,0)
 stop();start()
 assert.equal((await call('/local/offices')).offices[0].title,'실험실')
 assert.equal((await call('state')).team[0].level,11)
 assert.equal((await call('state')).roomGuides[11],'검증원칙')
 console.log('PASS isolated office restart, guest routing, team moves, scope guards and layered instructions')
}finally{stop();fs.rmSync(base,{recursive:true,force:true})}
