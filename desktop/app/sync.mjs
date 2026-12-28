import {pcSeat} from './worker/staff-models.js'
import {sessionStore} from './session-store.mjs'
import {checkPoll,SyncConflict,syncDelay} from './sync-policy.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {office} from './worker/office.js'
import {login,client} from './mobile/net.mjs'
import {randomUUID,createHash} from 'node:crypto'
const uid='settalk-personal'
// Only export report fields. Approval versions are attached separately after opt-in.
const mobileText=v=>typeof v==='string'?v.replace(/\[파일: ([^\n\r]{1,100})\]\r?\n[\s\S]*?(?:\r?\n\[\/파일\]|$)/gi,'📎 $1 · PC에서 열기'):''
export function reportOffice(id,title,s={},orders=[],scope=0){
 const rows=[],people=new Map((s.team||[]).map(a=>[a.id,a.name]))
 const browserLog=c=>c.browserEvents?.map(e=>new Date(e.at).toLocaleString('ko-KR')+' · '+e.text).join('\n')
 const receipts=new Map([...(s.deliveries||[])].reverse().map(x=>[x.key,x]))
 const text=mobileText
 function add(key,kind,goal,status,at,parts,author,urgent=false){
  const receipt=receipts.get(key)
  rows.push({key,kind,title:text(goal)||kind,status:text(status),at:receipt?.at||at||0,author:text(author),
   via:text(receipt?.desk),urgent,parts:parts.filter(x=>x[1]).map(([name,body])=>[text(name),text(body)])})
 }
 for(const c of s.cards||[]){
  if(c.run&&orders.some(j=>j.id===c.run.id&&j.spaces.includes(scope)))continue
  if(!c.result&&!c.feedback&&!['approve','done'].includes(c.stage))continue
  add('card:'+c.id,'결재',c.project+' · '+c.text,c.run?.status||({approve:'대표 결재 대기',review:'검토 중',done:'결재 완료'})[c.stage]||'수정 중',c.at,
   [['업무 내용',c.text],['확인 사항',c.run?.reason],['다음 행동',c.run?.next],['결과',c.result],['검토 의견',c.feedback],['브라우저 기록',browserLog(c)]],people.get(c.author||c.assignee),c.stage==='approve')
 }
 for(const p of [s.development,...s.devHistory||[]].filter(Boolean)){
  add('dev:'+p.id,'개발',p.goal,p.status,p.ended||p.at||p.time||p.started,[['완료 기준',p.criteria],['확인 사항',p.issue],...(p.steps||[]).flatMap(t=>[['수정 사항',t.type==='final'&&t.order],[[t.label,t.name].filter(Boolean).join(' · '),t.answer]])],people.get(p.lead),p.status==='검토 대기')
 }
 for(const j of orders){
  if(!j.spaces?.includes(scope))continue
  const parts=[['합격 기준',j.criteria],['검수 항목',j.checklist],['조사 출처',j.evidence?.urls.join('\n')],['수집하지 못한 출처',j.evidence?.missing.join(', ')],['PC 파일',j.savedFile?'저장 완료':j.saveError]]
  for(const t of j.tasks||[]){
   parts.push([t.goal||'결과',t.result],['확인 사항',t.problem||t.wait])
   for(const m of t.history||[])parts.push([[m.name,m.stage].filter(Boolean).join(' · '),m.text])
  }
  if(j.card){
   const c=s.cards?.find(x=>x.run?.id===j.id)
   if(c)parts.push(['브라우저 기록',browserLog(c)],['팀',s.areaNames?.[c.level]||j.card.team],['담당',people.get(c.assignee)||c.run.person],['단계',c.run.phase],['검토 근거',c.feedback],['다음 행동',c.run.next])
  }
  add('desk:'+j.id,j.individual?'개별 자동화':'비서 보고',j.card?j.card.project+' · '+j.goal:j.goal,j.status,j.at,parts,j.ownerName||'비서실',['결과 확인','확인 필요'].includes(j.status))
 }
 for(const j of s.jobs||[]){
  const names=new Map((j.members||[]).map(m=>[m.id,m.name]))
  add('job:'+j.id,'업무 기록',j.goal,j.phase,j.events?.at(-1)?.time,
   [['최종 결과',j.result],['확인 사항',j.error],...(j.events||[]).map(e=>[[names.get(e.from),e.type].filter(Boolean).join(' · '),e.text])],names.get(j.members?.[0]?.id))
 }
 for(const p of [s.pilot,...s.reports||[]].filter(Boolean)){
  if(rows.some(r=>r.key==='project:'+p.id))continue
  add('project:'+p.id,'프로젝트',p.title,p.posted?'게시 완료':p.approved?'승인 완료':p.status||'단계별 결과',p.at,
   (p.steps||[]).flatMap((t,i)=>[[t.name+' · 직접 게시 기록',p.channelRecords?.[i]?.url],[[t.name,t.status].filter(Boolean).join(' · '),t.output||t.issue],...(t.slides||[]).map(x=>[x.title,x.copy])]))
 }
 const log=(s.log||[]).filter(m=>!m.to&&!m.cancelled)
 const roots=new Map(log.filter(m=>!m.replyTo&&!m.broadcast?.some(b=>b.attendance)).map(m=>[m.id,m]))
 for(const m of log){
  const root=roots.get(m.replyTo)
  if(!root||m.from==='me')continue
  add('chat:'+m.id,'팀 답변',root.text,({review:'검토',draft:'초안'})[m.phase]||'답변',m.time,[['요청',root.text],[m.name,m.text]],m.name)
 }
 return {id,title,rows}
}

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
 staff:{title:s.title,off:s.off,team:s.team.filter(a=>a.kind==='guest').map(a=>({id:a.id,name:a.name,role:a.role,parent:s.org[a.id]?.parent,rank:s.org[a.id]?.rank,ready:!!(a.worker&&Date.now()-a.last<60000&&(!pcSeat(a.provider)||a.config&&a.chatVersion===1)),online:Date.now()-a.last<60000,lastReplyAt:a.lastReplyAt}))},
 talk:s.log.filter(m=>!m.to).slice(-35).map(m=>({public:true,mine:m.from==='me',name:m.name,text:mobileText(m.text).slice(0,1400),time:m.time})),
 room:s.huddle.messages.slice(-30).map(m=>({employee:m.from==='me'&&!m.group&&!m.project&&!m.devTask&&!m.parent?m.to:null,topic:m.prep||(m.fork?'위임':m.parent?'질문':m.phase),by:m.by,to:m.recipient,status:m.status,issue:m.issue,handoff:m.covered?m.covered+' · '+(m.handoff||'연결 대기')+' → '+m.recipient:'',text:mobileText(m.body).slice(0,1400),reply:mobileText(m.reply).slice(0,2100),replyAt:m.replyAt,time:m.time})),
 work:{alerts,ready:!!s.pipelineDefaults?.teams?.length,pilot:p&&{assist:p.assist,sourceCount:p.evidence?.rows.length,summary:messages.findLast(m=>m.project===p.id&&m.prep==='경영실 취합'&&m.reply)?.reply.slice(0,500),id:p.id,title:p.title,steps:p.steps.map(output),version:reviewable(p)?p.version:undefined,approved:p.approved,posted:p.posted,waiting:Object.values(p.flow||{}).filter(x=>x?.status&&x?.id&&x.status!=='완료').map(j=>[j.name,j.issue||j.status])}}
 }
 return sections
}
export function command(s,q){
 const b=q.body
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error('요청 형식을 확인하세요.')
 if(q.kind==='ask'&&b.to==='team'&&typeof b.text==='string'&&b.text.trim()&&b.text.length<=1400){
  const text=b.text.trim()
  if(/^@(?:전체|all)(?=[\s,!?，。]|$)/i.test(text)){
   if(!Array.isArray(b.targets)||!b.targets.length)throw Error('답장 받을 직원을 확인하세요.')
   return ['send',{text,broadcast:b.targets,expectedOffice:s.officeCode,attendance:/출석\s*(체크|확인)/.test(text)}]
  }
  return ['send',{text}]
 }
 if(q.kind==='ask'&&typeof b.to==='string'&&typeof b.text==='string')return ['room-ask',{to:b.to,text:b.text}]
 if(q.kind==='approve'&&reviewable(s.pilot)&&b.id&&b.version&&b.version===s.pilot?.version&&s.pilot.id===b.id)return ['company',{op:'approve',id:b.id,version:b.version}]
 if(q.kind==='start'){
  const d=s.pipelineDefaults
  if(!d?.teams?.length)throw Error('PC에서 팀 배정을 먼저 저장하세요.')
  return ['company',{...d,op:'start',mode:'auto',selection:'auto',teams:d.teams.map(t=>t.crew),ids:d.teams.map(t=>t.id),urls:['','',''],title:'소재 조사 중',focus:String(b.focus||'IT').slice(0,70)}]
 }
 throw Error('승인 대상이나 요청이 바뀌었습니다.')
}
function mobileVersion(grant,space,key,item){
 return createHash('sha256').update(JSON.stringify([grant,space,key,item])).digest('hex')
}
function decision(state,space,key,grant){
 const p=state.development
 if(p?.status==='검토 대기'&&key==='dev:'+p.id&&p.steps[p.index]?.answer){
  const t=p.steps[p.index]
  return {version:mobileVersion(grant,space,key,p),op:'development',data:{id:p.id,lead:p.lead,index:p.index,request:t.request}}
 }
 const c=state.cards?.find(x=>!x.run&&'card:'+x.id===key&&x.stage==='approve'&&x.result)
 if(c)return {version:mobileVersion(grant,space,key,c),op:'board',data:{id:c.id,version:c.version}}
}
function deskVersion(grant,space,j){
 return mobileVersion(grant,space,'desk:'+j.id,[j.id,j.rev,j.goal,j.tasks.map(t=>[t.result,t.review])])
}
function deskJobs(target){
 return target.desk.command({op:'view'}).jobs.filter(j=>!j.post&&j.spaces.includes(target.scope)&&(j.status==='결과 확인'||j.individual&&!j.closed))
}
function deskDecision(target,q,grant){
 const b=q.body
 if(target.desk.decisionSeen(q.id))return '이미 처리된 요청'
 const j=deskJobs(target).find(j=>'desk:'+j.id===b.key)
 if(!j||deskVersion(grant,b.space,j)!==b.version)throw Error('보고가 바뀌었어요. 최신 보고를 확인하세요.')
 if(j.status!=='결과 확인'){
  if(j.individual&&!j.closed&&b.action===(j.high?'normal':'urgent')){
   target.desk.decide(q.id,{op:'priority',id:j.id,rev:j.rev})
   return j.high?'일반 순서로 변경':'우선 배정 요청'
  }
  if(!j.individual||j.closed||b.action!==(j.pause?'resume':'pause'))throw Error('실행 상태가 변경됐어요.')
  target.desk.decide(q.id,{op:'pause',id:j.id,rev:j.rev})
  return j.pause?'업무 재개':'새 배정 일시 정지'
 }
 const index=j.individual?j.tasks.length-1:j.tasks.length===1?0:j.tasks.findIndex(t=>t.final)
 const revise=b.action==='revise'
 if(!revise&&b.action!=='accept'||revise&&(index<0||typeof b.text!=='string'||!b.text.trim()||b.text.length>700))throw Error('수정할 단계와 내용을 확인하세요.')
 target.desk.decide(q.id,{op:revise?'revise':'accept',id:j.id,rev:j.rev,index,text:b.text})
 return revise?'수정 요청 전달':'결과 확정'
}
function mobileCommand(s,q,grant){
 const b=q.body
 if(!grant||b.grant!==grant)throw Error('모바일 업무 권한이 변경됐어요. PC에서 다시 확인하세요.')
 if(s.off)throw Error('선택한 사무실이 퇴근 중이에요. 출근 후 다시 요청하세요.')
 if(q.kind==='ask'){
  if(b.action==='project'&&s.devOffice&&typeof b.lead==='string'&&s.team.some(a=>a.id===b.lead&&a.worker&&a.kind==='guest'))
   return ['development',{op:'start',goal:b.text,lead:b.lead,auditor:b.auditor,criteria:b.criteria},'개발 프로젝트 시작']
  if(b.action==='chat'&&typeof b.text==='string'&&b.text.trim()&&b.text.length<=1400){
   const [op,data]=command(s,{kind:'ask',body:{to:b.recipient,text:b.text,targets:b.targets}})
   return [op,data,'업무함 전달']
  }
 }
 if(q.kind==='approve'&&['accept','revise'].includes(b.action)){
  const d=decision(s,b.space,b.key,grant)
  if(!d||b.version!==d.version)throw Error('이미 처리됐거나 결과가 바뀌었어요. 최신 보고를 확인하세요.')
  const revise=b.action==='revise'
  if(revise&&(typeof b.text!=='string'||!b.text.trim()||b.text.length>1000))throw Error('수정 사항을 1~1,000자로 입력하세요.')
  const action=d.op==='board'?{action:revise?'return':'approve'}:{op:revise?'revise':'finish'}
  return [d.op,{...d.data,...action,text:revise?b.text.trim():''},revise?'수정 요청 전달':'승인 완료']
 }
 throw Error('모바일 요청을 다시 확인하세요.')
}
export async function tick(env,db,device,cache,reports=false,grant=''){
 let state=await office(env.DB,uid,'state',{})
 if(!reports&&!state.team.length&&!state.log.length&&!state.pilot&&!cache.clearReports)throw Error('먼저 노트북에서 사무실을 가져오거나 직원을 추가하세요.')
 const start=Date.now(),mono=performance.now()
 const q=await db('rpc/st_poll',{device_id:device})
 const fresh=()=>checkPoll(q,Math.max(Date.now()-start,performance.now()-mono))
 fresh()
 const spaces=reports&&grant&&env.mobileSpaces?await env.mobileSpaces():null
 const scoped=q.body&&Object.hasOwn(q.body,'space')
 if(q.id&&(scoped||!state.off)){
  let result
  try{
   if(scoped){
    const target=spaces?.get(q.body.space)
    if(!target||q.body.grant!==grant)throw Error('사무실 또는 모바일 업무 권한을 확인하세요.')
    if(q.kind==='approve'&&typeof q.body.key==='string'&&q.body.key.startsWith('desk:')){
     fresh();result=deskDecision(target,q,grant)
    }else if(!target.store.applied(q.id)){
     const s=await office(target.store.DB,target.uid,'state',{})
     const [op,data,message]=mobileCommand(s,q,grant)
     fresh();await target.store.once(q.id,op,data)
     result=message
    }else result='이미 처리된 요청'
   }else if(!env.applied(q.id)){
    const [op,data]=command(state,q)
    fresh();await env.once(q.id,op,data)
   }
   result??=q.kind==='ask'?'업무함 전달':q.kind==='start'?'프로젝트 시작':'승인 완료'
  }catch(e){if(!/[가-힣]/.test(e.message))throw e;result='확인 필요 · '+e.message.slice(0,150)}
  fresh();await db('st_commands?id=eq.'+q.id+'&finished=is.null',{result,finished:new Date().toISOString()},'PATCH')
  state=await office(env.DB,uid,'state',{})
 }
 const sections=project(state)
 if(reports&&env.reportOffices)sections.work.inbox=await env.reportOffices()
 if(spaces&&sections.work.inbox){
  const inbox=sections.work.inbox
  inbox.grant=grant
  for(const o of inbox.offices){
   const target=spaces.get(o.id)
   if(!target)continue
   try{
    const s=o.id==='main'?state:await office(target.store.DB,target.uid,'state',{})
    if(o.id!=='main'){
     const {staff,room,talk}=project(s)
     for(const a of staff.team)a.worker=!!s.team.find(t=>t.id===a.id)?.worker
     o.chat={staff,room,talk,active:s.development?.id}
    }
    // Bind the version to the very same snapshot that supplied the visible text.
    const visible=reportOffice(o.id,o.title,{cards:s.cards,development:s.development}).rows
    const jobs=o.rows.some(r=>r.key.startsWith('desk:'))?deskJobs(target):[]
    for(const r of o.rows){
     if(!r.urgent&&!r.key.startsWith('desk:'))continue
     if(r.key.startsWith('desk:')){
      const j=jobs.find(j=>r.key==='desk:'+j.id)
      if(j&&j.status===r.status&&JSON.stringify(reportOffice(o.id,o.title,{team:s.team,areaNames:s.areaNames,cards:s.cards?.filter(c=>c.run?.id===j.id)},[j],target.scope).rows[0].parts)===JSON.stringify(r.parts)){
       if(j.status!=='결과 확인'){
        r.control={version:deskVersion(grant,o.id,j),action:j.pause?'resume':'pause',priority:j.high?'normal':'urgent'}
        continue
       }
       r.version=deskVersion(grant,o.id,j)
       r.canRevise=!!j.individual||j.tasks.length===1||j.tasks.some(t=>t.final)
      }
      continue
     }
     const d=decision(s,o.id,r.key,grant)
     const current=visible.find(x=>x.key===r.key)
     if(d&&current?.title===r.title&&JSON.stringify(current.parts)===JSON.stringify(r.parts))r.version=d.version
    }
   }catch{inbox.warnings.push(o.title+' 모바일 업무 연결 확인 필요')}
  }
 }
 const card=state.pilot?.steps[3]?.cardKey
 if(env.deploy?.media&&sections.work.pilot&&/^[a-f0-9-]{36}$/.test(card)){
  const destination=env.deploy.url+'/'+card
  if(cache.destination!==destination){cache.destination=destination;cache.uploaded=new Set()}
  const room=createHash('sha256').update('office:'+uid).digest('hex')
  for(let i=0;i<5;i++){
   const id=card+'_'+i
   if(cache.uploaded.has(id))continue
   const img=env.BUCKET.get(room+'/cards/'+id)
   if(img)try{fresh();await db.image(env.deploy.url+'/cards/'+id,img.body);cache.uploaded.add(id)}catch{break}
   break
  }
  if([0,1,2,3,4].every(i=>cache.uploaded.has(card+'_'+i)))sections.work.pilot.card=card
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
  fresh();await db('st_sections?on_conflict=owner_id,slot',rows,'POST',{Prefer:'resolution=merge-duplicates,return=minimal'})
  Object.assign(cache,hashes)
 }
}
export function bridge(env,home,{makeClient=client,signIn=login,store=sessionStore(home)}={}){
 const flag=path.join(home,'sync-paused')
 let paused=fs.existsSync(flag),failures=0,next=0
 const pauseMessage='다른 PC 연결 감지 · 원본 PC를 확인하고 재개하세요.'
 let needsClear=false
 let auth,db,lock=false,cache={},status='연결 전'
 function deployed(){
  try{
   const d=JSON.parse(fs.readFileSync(path.join(home,'mobile-deploy.json')))
   if(/^https:\/\/settalk-mobile-yfjztasb\.[a-z0-9-]+\.workers\.dev$/.test(d.url))return d
  }catch{}
 }
 function save(s){
  const data={...s,mobileGrant:auth?.mobileGrant,reports:auth?.reports===true,device:auth?.device||randomUUID()}
  store.write(data);auth=data
 }
 function open(s){auth=s;db=makeClient(s,save);cache={};next=0;failures=0}
 async function sync(){
  if(!db||lock||paused||performance.now()<next)return
  lock=true
  try{
   env.deploy=deployed()
   await tick(env,db,auth.device,cache,auth.reports===true,auth.mobileGrant)
   delete cache.clearReports
   if(failures)env.health?.record('connected')
   failures=0;status='연결됨 · '+new Date().toLocaleTimeString('ko-KR')
  }catch(e){
   cache={clearReports:cache.clearReports}
   if(e instanceof SyncConflict){
    paused=true;env.health?.record('conflict');status=pauseMessage
    try{fs.writeFileSync(flag,'1',{flush:true})}catch{status+=' · 상태 저장 실패'}
   }else{
    failures++;env.health?.record('sync')
    status=/[가-힣]/.test(e.message)?e.message:'연결을 다시 시도하고 있어요.'
   }
  }finally{next=performance.now()+syncDelay(failures);lock=false}
 }
 try{
  const saved=store.read()
  if(saved){open(saved);if(paused)status=pauseMessage;else sync()}
 }catch{
  needsClear=true
  status='저장된 인증 정보 보호 또는 읽기 실패 · 기존 파일을 유지하고 동기화를 중지했어요. 연결 해제 후 다시 로그인하세요.'
 }
 const timer=setInterval(sync,5000);timer.unref()
 const act=async({op,email,password})=>{
  if(op==='login'||op==='signup'){
   if(lock||db||needsClear)throw Error('기존 동기화 연결을 먼저 확인하세요.')
   lock=true
   try{
    const s=await signIn(email,password,op==='signup')
    if(!s)return {status:'메일에서 가입을 확인한 뒤 여기서 로그인하세요.'}
    save(s);open(auth)
   }finally{lock=false}
   await sync()
  }else if(op==='mobile-on'||op==='mobile-off'){
   if(!db||paused||lock||!env.mobileSpaces)throw Error('동기화가 끝나면 다시 시도하세요.')
   const data={...auth,mobileGrant:op==='mobile-on'?randomUUID():undefined,reports:op==='mobile-on'||auth.reports===true}
   store.write(data);auth=data;next=0;cache={clearReports:true}
   await sync()
  }else if(op==='reports-on'||op==='reports-off'){
   if(!db||paused||lock||!env.reportOffices)throw Error('동기화 연결과 진행 상태를 확인한 뒤 다시 시도하세요.')
   const data={...auth,reports:op==='reports-on',mobileGrant:op==='reports-on'?auth.mobileGrant:undefined}
   store.write(data);auth=data;next=0;cache={clearReports:op==='reports-off'}
   await sync()
  }else if(op==='resume'){
   if(!paused||lock||!db)throw Error('동기화 상태를 확인하세요.')
   fs.rmSync(flag,{force:true})
   paused=false;next=0;cache={};env.health?.record('resume');await sync()
  }else if(op==='off'){
   if(lock)throw Error('동기화 후 다시 시도하세요.')
   lock=true
   try{
    const previous=db
    store.clear()
    db=null;auth=null;cache={};paused=false;needsClear=false
    status='이 PC에서 연결 해제됨 · 서버 세션 종료 미확인'
    fs.rmSync(flag,{force:true})
    if(previous?.logout){
     try{await previous.logout();status='이 PC 연결 해제 및 서버 세션 종료됨'}catch{}
    }
   }finally{lock=false}
  }
  return {status,mobile:!!auth?.mobileGrant,reports:auth?.reports===true,connected:!!db,needsClear,paused,url:deployed()?.url}
 }
 act.busy=()=>lock
 act.close=()=>clearInterval(timer)
 return act
}
