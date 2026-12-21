import fs from 'node:fs'
import path from 'node:path'
import {office} from './worker/office.js'
import {login,client} from './mobile/net.mjs'
import {randomUUID,createHash} from 'node:crypto'
const uid='settalk-personal'
function output(t){return {name:t.name,status:t.status,issue:t.issue,output:t.output,slides:t.slides}}
function reviewable(p){
 return !!(p?.version&&!p.steps[3]?.imageMissing&&!p.archived&&!p.approved&&p.steps.length===6&&p.steps.every(t=>t.status==='완료')&&p.steps[4].passed&&p.steps[5].passed)
}
export function project(s){
 const p=s.pilot&&!s.pilot.archived?s.pilot:null
 const messages=s.huddle.messages
 const alerts=[]
 if(p){
  if(p.steps[3]?.imageMissing&&!p.approved)alerts.push({title:'이전 카드 이미지 누락',detail:'이전 사무실의 이미지를 확인한 후 PC에서 승인하세요.'})
  for(const t of p.steps){
   const m=messages.find(x=>x.id===t.request)
   if(t.status==='확인 필요'||/접속 대기/.test(t.status))alerts.push({title:t.name+' · '+(m?.recipient||'담당자 확인'),detail:t.issue||m?.issue||t.status})
  }
  for(const j of Object.values(p.flow||{}))if(j?.status==='확인 필요')alerts.push({title:j.name||'조사',detail:j.issue||'조사 결과 확인 필요'})
 }
 for(const m of messages.slice(-15))if(m.status==='실패'&&!m.project&&m.issue)alerts.push({title:m.recipient+' · 요청 실패',detail:m.issue})
 const sections={
 staff:{title:s.title,off:s.off,team:s.team.filter(a=>a.kind==='guest').map(a=>({id:a.id,name:a.name,role:a.role,parent:s.org[a.id]?.parent,rank:s.org[a.id]?.rank,online:Date.now()-a.last<60000,lastReplyAt:a.lastReplyAt}))},
 talk:s.log.slice(-35).map(m=>({name:m.name,text:m.text?.slice(0,900),time:m.time})),
 room:s.huddle.messages.slice(-30).map(m=>({topic:m.prep||(m.fork?'위임':m.parent?'질문':m.phase),by:m.by,to:m.recipient,status:m.status,issue:m.issue,handoff:m.covered?m.covered+' · '+(m.handoff||'연결 대기')+' → '+m.recipient:'',text:m.body?.slice(0,450),reply:m.reply?.slice(0,700),time:m.time})),
 work:{alerts,ready:!!s.pipelineDefaults?.teams?.length,pilot:p&&{assist:p.assist,sourceCount:p.evidence?.rows.length,summary:messages.findLast(m=>m.project===p.id&&m.prep==='경영실 취합'&&m.reply)?.reply.slice(0,500),id:p.id,title:p.title,steps:p.steps.map(output),version:reviewable(p)?p.version:undefined,approved:p.approved,posted:p.posted,waiting:Object.values(p.flow||{}).filter(x=>x?.status&&x?.id&&x.status!=='완료').map(j=>[j.name,j.issue||j.status])}}
 }
 return sections
}
export function command(s,q){
 const b=q.body
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('요청 형식을 확인하세요.')
 if(q.kind==='ask'&&typeof b.to==='string'&&typeof b.text==='string')return ['room-ask',{to:b.to,text:b.text}]
 if(q.kind==='approve'&&reviewable(s.pilot)&&b.id&&b.version&&b.version===s.pilot?.version&&s.pilot.id===b.id)return ['company',{op:'approve',id:b.id,version:b.version}]
 if(q.kind==='start'){
  const d=s.pipelineDefaults
  if(!d?.teams?.length)throw Error('PC에서 팀 배정을 먼저 저장하세요.')
  return ['company',{...d,op:'start',mode:'auto',selection:'auto',teams:d.teams.map(t=>t.crew),ids:d.teams.map(t=>t.id),urls:['','',''],title:'소재 조사 중',focus:String(b.focus||'IT').slice(0,70)}]
 }
 throw Error('승인 대상이나 요청이 바뀌었습니다.')
}
export async function tick(env,db,device,cache){
 let state=await office(env.DB,uid,'state',{})
 if(!state.team.length&&!state.log.length&&!state.pilot)throw Error('먼저 노트북에서 사무실을 가져오거나 직원을 추가하세요.')
 const q=await db('rpc/st_poll',{device_id:device})
 if(q.busy)throw Error('다른 PC가 실행 중이에요. 종료 후 90초 뒤 다시 확인하세요.')
 if(q.id&&!state.off){
  let result
  try{
   if(!env.applied(q.id)){
    const [op,data]=command(state,q)
    await env.once(q.id,op,data)
   }
   result=q.kind==='ask'?'업무함 전달':q.kind==='start'?'프로젝트 시작':'승인 완료'
  }catch(e){if(!/[가-힣]/.test(e.message))throw e;result='확인 필요 · '+e.message.slice(0,150)}
  await db('st_commands?id=eq.'+q.id+'&finished=is.null',{result,finished:new Date().toISOString()},'PATCH')
  state=await office(env.DB,uid,'state',{})
 }
 const sections=project(state)
 const card=state.pilot?.steps[3]?.cardKey
 if(env.deploy?.media&&sections.work.pilot&&/^[a-f0-9-]{36}$/.test(card)){
  const room=createHash('sha256').update('office:'+uid).digest('hex')
  for(let i=0;i<5;i++){
   const id=card+'_'+i
   if(cache[id])continue
   const img=env.BUCKET.get(room+'/cards/'+id)
   if(img)try{await db.image(env.deploy.url+'/cards/'+id,img.body);cache[id]=true}catch{break}
   break
  }
  if([0,1,2,3,4].every(i=>cache[card+'_'+i]))sections.work.pilot.card=card
 }
 const preview=sections.work.pilot
 if(preview?.version&&card&&!preview.card){
  delete preview.version
  sections.work.alerts.push({title:'인스타 이미지 확인 필요',detail:env.deploy?.media?'이미지 5장이 동기화되면 승인할 수 있어요.':'노트북에서 이미지를 확인하고 승인하세요.'})
 }
 sections.pulse={minute:Math.floor(Date.now()/60000)}
 const rows=[],hashes={}
 for(const [slot,payload] of Object.entries(sections)){
  const hash=createHash('sha256').update(JSON.stringify(payload)).digest('hex')
  if(cache[slot]!==hash){rows.push({slot,payload});hashes[slot]=hash}
 }
 if(rows.length){
  await db('st_sections?on_conflict=owner_id,slot',rows,'POST',{Prefer:'resolution=merge-duplicates,return=minimal'})
  Object.assign(cache,hashes)
 }
}
export function bridge(env,home){
 const file=path.join(home,'sync.json')
 let auth,db,lock=false,cache={},status='연결 전'
 function deployed(){
  try{
   const d=JSON.parse(fs.readFileSync(path.join(home,'mobile-deploy.json')))
   if(/^https:\/\/settalk-mobile-reviewdemo\.[a-z0-9-]+\.workers\.dev$/.test(d.url))return d
  }catch{}
 }
 function save(s){
  auth={...s,device:auth?.device||randomUUID()}
  fs.writeFileSync(file+'.tmp',JSON.stringify(auth),{mode:0o600});fs.renameSync(file+'.tmp',file)
 }
 function open(s){auth=s;db=client(s,save);cache={}}
 async function sync(){
  if(!db||lock)return
  lock=true
  try{env.deploy=deployed();await tick(env,db,auth.device,cache);status='연결됨 · '+new Date().toLocaleTimeString('ko-KR')}
  catch(e){status=/[가-힣]/.test(e.message)?e.message:'연결을 다시 시도하고 있어요.'}
  finally{lock=false}
 }
 if(fs.existsSync(file)){try{open(JSON.parse(fs.readFileSync(file)));sync()}catch{status='다시 로그인하세요.'}}
 setInterval(sync,15000).unref()
 return async({op,email,password})=>{
  if(op==='login'||op==='signup'){
   if(lock)throw Error('동기화 후 다시 시도하세요.')
   const s=await login(email,password,op==='signup')
   if(!s)return {status:'메일에서 가입을 확인한 뒤 여기서 로그인하세요.'}
   save(s);open(auth);await sync()
  }
  if(op==='off'){
   if(lock)throw Error('동기화 후 다시 시도하세요.')
   db=null;auth=null;fs.rmSync(file,{force:true});status='연결 해제됨'
  }
  return {status,connected:!!db,url:deployed()?.url}
 }
}
