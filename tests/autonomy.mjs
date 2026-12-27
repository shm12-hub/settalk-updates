import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
import {secretary} from '../desktop/app/secretary.mjs'
import {instagram,reference} from '../desktop/app/integrations.mjs'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'auto-test-'))
const main=storage(home),dev=storage(path.join(home,'dev'),'settalk-development')
const api=(op,d)=>office(main.DB,d.ticket?null:'settalk-personal',op,d)
const calls=[]
const mock=async(url,opts)=>{
 calls.push(url)
 assert.equal(opts.redirect,'error')
 assert(!url.includes('mock-token'))
 if(url.includes('api.github.com/'))return new Response('class Test {}')
 if(url.includes('/export?'))return new Response('기획 문서')
 if(url.includes('googleapis.com'))return Response.json({mimeType:'application/vnd.google-apps.document'})
 assert.equal(opts.headers.Authorization,'Bearer mock-token')
 if(url.includes('/me?'))return Response.json({username:'sample',user_id:'12345'})
 if(url.endsWith('/media')){
  assert.equal(opts.body.get('caption'),'최종 캡션')
  assert.equal(opts.body.get('image_url'),'https://example.org/a.jpg')
  return Response.json({id:'54321'})
 }
 if(url.includes('status_code'))return Response.json({status_code:'FINISHED'})
 assert(url.endsWith('/media_publish'))
 return Response.json({id:'9876'})
}
const ig=instagram(home,mock,s=>s)
let desk=secretary(main,dev,ig)
const cmd=(op,d={})=>desk.command({...d,op}),view=()=>cmd('view')
async function join(name){
 const user=await api('invite',{provider:'codex',name,role:'기획'})
 const config={model:'default-model',effort:'high'}
 await api('enter',{ticket:user.ticket,connector:'codex',chatVersion:1,catalog:[{model:config.model,efforts:['high']}],config})
 return user
}
try{
 await ig.connect('mock-token')
 const a=await join('제작'),b=await join('독립검토')
 const rule={scope:0,owner:a.id,planner:a.id,model:'',revision:0,goal:'소개문',minutes:15,enabled:true,continuous:true,post:true,accountId:'12345',images:'https://example.org/a.jpg'}
 cmd('prefs',{harness:'작성자전용',checklist:'공통기준'})
 assert.throws(()=>cmd('individual-save',{...rule,images:'file:///secrets.jpg'}))
 cmd('individual-save',rule)
 assert(!JSON.stringify(view()).includes('mock-token'))
 const respond=async(person,text)=>{
  desk.tick()
  const call=view().jobs[0].tasks[0].call
  assert.equal(call.id,person.id)
  const ref={ticket:person.ticket,id:call.key,stage:'draft'}
  const q=await api('chat-start',ref)
  if(person===b){assert(!q.text.includes('작성자전용'));assert(q.text.includes('공통기준'))}
  else assert(q.text.includes('작성자전용'))
  await api('chat-end',{...ref,text})
 }
 const plan='[{"office":0,"task":"캡션","after":[]}]'
 await respond(a,plan)
 await respond(a,'초안')
 await respond(b,'반려\n수치 오류')
 await respond(a,'최종 캡션')
 assert(!calls.some(x=>x.endsWith('/media')))
 await respond(b,'통과\n조건 충족')
 desk.tick();desk.tick()
 await new Promise(r=>setTimeout(r,50))
 assert.equal(view().jobs[0].post.media,'9876')
 assert(!view().individual[0].enabled)
 assert.equal(calls.filter(x=>x.endsWith('/media_publish')).length,1)
 const save=d=>cmd('individual-save',{...rule,revision:view().individual[0].revision,...d})
 save({})
 await respond(a,plan);await respond(a,'최종 캡션');await respond(b,'통과\n근거')
 desk.tick()
 assert.equal(view().jobs[0].closed,'게시 보류')
 assert.equal(calls.filter(x=>x.endsWith('/media_publish')).length,1)
 save({post:false})
 await respond(a,plan);await respond(a,'다음 주제');await respond(b,'통과\n근거')
 desk.close();desk=secretary(main,dev,ig);desk.tick()
 const q=(await api('state',{ticket:a.ticket})).questions
 assert(q.some(x=>x.text.includes('다음 주제')))
 cmd('individual-stop',{...rule,revision:view().individual[0].revision})
 desk.tick()
 assert(!view().individual[0].enabled)
 console.log('PASS independent rejection, revision, publishing once, duplicate guard, continuous restart and stop')
 assert.equal((await reference({source:'github',link:'https://github.com/test/repo/blob/main/test.java'},mock)).text,'class Test {}')
 assert.equal((await reference({source:'drive',link:'https://docs.google.com/document/d/xyz/edit',token:'mock-token'},mock)).text,'기획 문서')
 await assert.rejects(reference({source:'github',link:'https://github.com.example.net/me/repo/blob/main/test'},mock))
 await assert.rejects(reference({source:'drive',link:'https://docs.google.com/document/d/abc/edit',token:'mock-token'},async()=>new Response('',{status:401})))
 console.log('PASS GitHub and Drive reference imports, host checks and expired token')
}finally{desk.close();main.close();dev.close();fs.rmSync(home,{recursive:true,force:true})}
