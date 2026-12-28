import {client,login} from './net.mjs'
const $=id=>document.getElementById(id),view=$('view'),form=$('ask'),who=form.querySelector('select'),msg=form.querySelector('textarea')
let api,tab=0,busy=false,timer,commands=[],cache={},stamps={},signature='',notice
function say(t){clearTimeout(notice);$('note').textContent=t;notice=setTimeout(()=>$('note').textContent='',6000)}
let alerts=null
function alertInbox(inbox){
 const pending=new Set((inbox?.offices||[]).flatMap(o=>o.rows.filter(r=>r.urgent).map(r=>JSON.stringify([o.id,r.key,r.version||r.at,r.status]))))
 const count=pending.size
 if(tabs[4])tabs[4].textContent=count?'보고 '+count:'업무 보고'
 document.title=(count?'('+count+') ':'')+'셋톡 · 내 사무실'
 if(alerts&&[...pending].some(id=>!alerts.has(id)))say('확인할 업무가 도착했어요. 업무 보고에서 확인하세요.')
 alerts=pending
}
let owner,signingIn=false,leaving=false
let images
function clearImages(){
 images?.abort()
 images=null
}
function enter(s){
 if(!s?.refresh||!s.access||!s.owner||!Number.isFinite(s.expires))throw Error('다시 로그인해 주세요.')
 owner=s.owner
 api=client(s,()=>{})
 $('login').hidden=true
 $('exit').hidden=$('main').hidden=false
 refresh()
}
$('login').onsubmit=async e=>{
 e.preventDefault()
 if(signingIn||api||leaving)return
 signingIn=true
 const [a,b]=e.target.elements
 try{enter(await login(a.value,b.value))}catch(x){say(x.message)}
 finally{b.value='';signingIn=false}
}
$('exit').onclick=async()=>{
 if(leaving||!api)return
 leaving=true
 alerts=null;alertInbox(null)
 clearImages()
 clearTimeout(timer)
 $('main').hidden=$('exit').hidden=true
 $('title').textContent='내 사무실'
 const prior=api
 api=null
 say('로그아웃 중…')
 try{await prior.logout()}catch{say('기기에서 로그아웃했지만 서버 세션 종료는 확인하지 못했어요.')}
 location.reload()
}
function el(parent,tag,text,cls){const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;parent.append(n);return n}
function card(title){const n=el(view,'article','','card');el(n,'h2',title);return n}
function row(box,title,detail){const d=el(box,'details');el(d,'summary',title);el(d,'pre',detail||'아직 답변이 없어요.')}
const date=v=>new Date(v).toLocaleString('ko-KR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
const inflight=new Set()
let space='main'
const draftKey=(id,scope=space)=>JSON.stringify([scope,id])
const selectedOffice=()=>cache.work?.inbox?.offices.find(o=>o.id===space)
const channel=()=>space==='main'?cache:selectedOffice()?.chat
const belongs=q=>(q.body?.space||'main')===space
function scoped(action,fields,scope=space){
 return {space:scope,grant:cache.work.inbox.grant,action,...fields}
}
function chooseOffice(inbox){
 const offices=inbox.offices.filter(o=>o.id==='main'||o.chat)
 const field=el(view,'select','','officePicker')
 field.setAttribute('aria-label','업무 사무실')
 for(const o of offices)field.add(new Option(o.title+(o.chat?.staff.off?' · 퇴근 중':''),o.id))
 field.value=space
 field.onchange=()=>{
  if(current)drafts.set(draftKey(current),msg.value)
  current='';msg.value='';space=field.value
  paint()
 }
}
function review(content,r){
 const last=commands.find(q=>q.kind==='approve'&&q.body?.version===r.version)
 if(last){
  el(content,'p',last.result||'결재 요청 전달 대기')
  if(!last.result||!last.result.startsWith('확인 필요'))return
 }
 if(r.kind==='개별 자동화')el(content,'small','승인하면 설정한 일정에 따라 다음 회차가 진행됩니다. 수정 요청은 마지막 단계에 전달돼요.')
 const accept=el(content,'button',r.kind==='개발'?'승인하고 프로젝트 완료':'승인','primary')
 const revise=el(content,'button','수정 요청')
 if(r.canRevise===false){revise.hidden=true;el(content,'small','단계별 수정은 PC 비서실에서 요청하세요.')}
 const submit=(btn,action,text='')=>send('approve',scoped(action,{key:r.key,version:r.version,text},r.office),btn)
 accept.onclick=async()=>{
  if(await decision(r.label+' · '+r.title+'\n이 결과를 승인할까요? 파일 변경이나 배포는 실행되지 않아요.'))submit(accept,'accept')
 }
 revise.onclick=async()=>{
  const limit=r.key.startsWith('desk:')?700:1000
  const text=(await decision('담당자에게 전달할 수정 사항을 입력하세요. (최대 '+limit+'자)',limit)).trim()
  if(!text)return
  if(text.length>limit)return say('수정 사항은 '+limit+'자 이내로 입력하세요.')
  submit(revise,'revise',text)
 }
}

function queued(kind,version){
 return commands.some(q=>q.kind===kind&&!q.result&&(kind==='start'||q.body?.version===version))
}
async function send(kind,body,btn){
 if(leaving||!api||btn.disabled||inflight.has(kind)||kind!=='ask'&&queued(kind,body.version))return
 btn.disabled=true
 inflight.add(kind)
 let token
 try{
 const bytes=new TextEncoder().encode(JSON.stringify({owner,kind,body}))
 token='request-'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('-')
 const id=sessionStorage.getItem(token)||crypto.randomUUID()
 sessionStorage.setItem(token,id)
  await api('st_commands',{id,kind,body},'POST',{Prefer:'return=minimal'})
  sessionStorage.removeItem(token);say('요청을 저장했어요. 노트북이 연결되면 전달됩니다.')
  const recipient=body.recipient||body.lead||body.to,scope=body.space||'main'
  if(body.action==='project')projectDrafts.delete(draftKey(recipient,scope))
  if(kind==='ask'&&space===scope&&msg.value.trim()===body.text&&(current===recipient||tabs.length<4))msg.value=''
  if(kind==='ask'&&drafts.get(draftKey(recipient,scope))?.trim()===body.text)drafts.delete(draftKey(recipient,scope))
  if(kind!=='ask'||tab===3){commands.unshift({kind,body,created:new Date().toISOString()});paint()}
  await refresh()
 }catch(e){if(e.status===409){sessionStorage.removeItem(token);say('이미 접수된 요청입니다.');await refresh()}else say(e.message)}
 finally{inflight.delete(kind);btn.disabled=false}
}
form.onsubmit=async e=>{
 e.preventDefault()
 const body={text:msg.value.trim(),to:who.value}
 if(!body.text||!body.to)return
 if(body.to==='team'&&/^@(?:전체|all)(?=[\s,!?，。]|$)/i.test(body.text)){
  const people=channel().staff.team.filter(a=>a.ready)
  if(!people.length)return say('답장 가능한 직원이 없어요. PC 연결을 확인하세요.')
  if(!await decision(people.map(a=>a.name).join(', ')+'에게 각각 답장을 요청할까요? 직원별로 AI 구독 사용량이 차감될 수 있어요.'))return
  body.targets=people.map(a=>a.id)
 }
 send('ask',space==='main'?body:scoped('chat',{recipient:body.to,text:body.text,targets:body.targets}),form.querySelector('button'))
}
const tabs=[...document.querySelectorAll('nav button')]
const drafts=new Map(),projectDrafts=new Map()
let current=''
if(tabs.length>=4)tab=3
function navigate(i,id=''){
 if(current)drafts.set(draftKey(current),msg.value)
 tab=i;current=id;msg.value=drafts.get(draftKey(id))||''
 paint()
}
function chatRooms(staff,room,talk){
 const list=[{id:'team',name:'팀 채팅',role:'전체 직원'},...staff.team]
 const selected=list.find(a=>a.id===current)
 const history=id=>id==='team'?talk.filter(m=>m.public===true):room.filter(m=>m.employee===id)
 const pending=id=>commands.filter(c=>belongs(c)&&c.kind==='ask'&&(c.body?.recipient||c.body?.to)===id&&(!c.result||c.result.startsWith('확인 필요')))
 if(!selected){
  if(current){drafts.set(draftKey(current),msg.value);msg.value=''}
  current=''
  for(const a of list){
   const b=el(view,'button','','thread'),last=history(a.id).at(-1),q=pending(a.id)[0]
   el(b,'span',a.id==='team'?'#':a.name.slice(0,1),'avatar')
   const line=el(b,'div')
   el(line,'b',a.name)
   el(line,'small',!q?(last?.reply||last?.text||a.role):(q.result||'전달 대기')+' · '+q.body.text)
   if(a.id!=='team')el(b,'small',a.online?'접속 중':'대기',a.online?'online':'')
   b.onclick=async()=>navigate(3,a.id)
  }
  return
 }
 form.hidden=false;who.value=current
 const head=el(view,'div','','roomTitle')
 el(head,'button','‹ 목록').onclick=()=>navigate(3)
 el(head,'b',selected.name)
 if(space!=='main'&&selected.worker&&!channel().active){
  const options=el(view,'details','','projectOptions')
  el(options,'summary','프로젝트 완료 기준 · 독립 검증')
  const criteria=el(options,'textarea');criteria.placeholder='완료 기준 (선택)';criteria.maxLength=600
  const auditor=el(options,'select');auditor.setAttribute('aria-label','검증 담당자')
  auditor.add(new Option('추가 독립 검증 없음',''))
  for(const a of staff.team)if(a.worker&&a.id!==current)auditor.add(new Option('검증 · '+a.name,a.id))
  el(options,'small','검증을 켜면 반려 시 최대 2회 자동 보완해요. 프로젝트 지시에만 적용됩니다.')
  const draft=projectDrafts.get(draftKey(current))||{}
  criteria.value=draft.criteria||'';auditor.value=draft.auditor||'';options.open=!!draft.open
  const remember=()=>{if(options.isConnected)projectDrafts.set(draftKey(current),{criteria:criteria.value,auditor:auditor.value,open:options.open})}
  options.ontoggle=criteria.oninput=auditor.onchange=remember
  const start=el(head,'button','프로젝트 지시')
  start.onclick=async()=>{
   const text=msg.value.trim()
   if(!text){msg.focus();return say('아래 입력창에 프로젝트 목표와 완료 기준을 적고 프로젝트 지시를 누르세요.')}
   if(await decision(selectedOffice().title+' · '+selected.name+' 총괄로 개발 프로젝트를 시작할까요? 팀 배정과 검토에 AI 사용량이 차감됩니다.\n'+text))
    send('ask',scoped('project',{lead:current,text,criteria:criteria.value,auditor:auditor.value}),start)
  }
 }
 const log=el(view,'div','','messages')
 if(space!=='main'&&channel().active){
  const report=el(head,'button','진행 보기')
  report.onclick=()=>navigate(0)
 }
 log.setAttribute('role','log')
 function bubble(mine,by,text,at,status){
  const line=el(log,'div','',mine?'mine':'other')
  if(!mine)el(line,'strong',by)
  el(line,'p',text)
  el(line,'small',[at&&date(at),status].filter(Boolean).join(' · '))
 }
 for(const r of history(current)){
  if(current==='team')bubble(r.mine,r.name,r.text,r.time)
  else{
   bubble(true,'',r.text,r.time,r.issue||r.status)
   if(r.reply)bubble(false,selected.name,r.reply,r.replyAt)
  }
 }
 for(const q of pending(current).reverse())bubble(true,'',q.body.text,q.created,q.result||'전달 대기')
 if(!log.childElementCount)el(log,'p',current==='team'?'팀에 메시지를 보내세요. @이름 또는 @전체로 답변을 요청하세요.':'직원에게 첫 메시지를 보내세요.')
 log.scrollTop=log.scrollHeight
}
tabs.forEach((b,i)=>b.onclick=async()=>navigate(i))
const filters={office:'',kind:'',query:'',urgent:false,opened:new Set()}
const reportWidth=globalThis.matchMedia?.('(min-width:760px)')
if(reportWidth)reportWidth.onchange=()=>{if(tab===4&&view.querySelector('.reportList'))paint()}
function showInbox(inbox){
 const panel=card('업무 보고')
 if(!inbox){
  el(panel,'p','PC의 더보기 → 설정 → 기기 · 업데이트 → 노트북 · 모바일 동기화에서 전체 업무 보고 동기화를 켜 주세요. 동기화가 끝나면 여기에 표시돼요.')
  return
 }
 for(const warning of inbox.warnings||[])el(panel,'p',warning)
 const list=inbox.offices.flatMap(o=>o.rows.map(r=>({...r,office:o.id,label:o.title})))
 list.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.at-a.at)
 const controls=el(panel,'div','','reportFilters')
 const results=el(view,'div','','reportList')
 const wide=reportWidth
 const reading=el(view,'div','','reading')
 const hint='왼쪽에서 읽을 보고서를 선택하세요.'
 reading.hidden=!wide?.matches
 function select(key,label,options){
  const field=el(controls,'select')
  field.setAttribute('aria-label',label)
  field.add(new Option(label,''))
  for(const [id,name] of options)field.add(new Option(name,id))
  if(!options.some(([id])=>id===filters[key]))filters[key]=''
  field.value=filters[key]
  field.onchange=()=>{filters[key]=field.value;render()}
 }
 select('office','전체 사무실',inbox.offices.map(o=>[o.id,o.title]))
 select('kind','모든 유형',[...new Set(list.map(r=>r.kind))].map(v=>[v,v]))
 const search=el(panel,'input')
 search.type='search';search.placeholder='제목, 담당자, 본문 검색'
 search.setAttribute('aria-label','보고서 검색')
 search.value=filters.query
 search.oninput=()=>{filters.query=search.value;render()}
 const bar=el(panel,'div','','reportBar')
 const urgent=el(bar,'button'),reset=el(bar,'button','초기화'),count=el(bar,'small')
 reset.onclick=()=>{
  filters.query=filters.kind=filters.office=search.value=''
  filters.urgent=false
  for(const f of controls.querySelectorAll('select'))f.value=''
  render()
 }
 urgent.onclick=()=>{filters.urgent=!filters.urgent;render()}
 function render(){
  results.replaceChildren()
  reset.hidden=!(filters.query||filters.kind||filters.office||filters.urgent)
  reading.textContent=hint
  if(wide?.matches&&filters.opened.size>1)filters.opened=new Set([...filters.opened].slice(-1))
  const q=filters.query.trim().toLowerCase()
  const matches=list.filter(r=>(!filters.office||filters.office===r.office)&&(!filters.kind||filters.kind===r.kind)&&
   (!q||[r.title,r.author,r.status,r.via,...r.parts.flat()].join(' ').toLowerCase().includes(q)))
  const visible=filters.urgent?matches.filter(r=>r.urgent):matches
  urgent.textContent='확인 필요 '+matches.filter(r=>r.urgent).length+'건'
  urgent.setAttribute('aria-pressed',String(filters.urgent))
  count.textContent=visible.length+'건 표시'
  if(!visible.length)el(results,'p',list.length?'조건에 맞는 보고가 없어요.':'아직 도착한 업무 보고가 없어요.')
  for(const r of visible){
   const key=r.office+'/'+r.key
   const entry=el(results,'details','','card')
   const title=el(entry,'summary')
   el(title,'small',r.label+' · '+r.kind)
   el(title,'b',r.title)
   el(title,'span',r.status,r.urgent?'needs':'')
   el(title,'small',[r.author,r.at&&date(r.at)].filter(Boolean).join(' · '))
   const content=el(entry,'div')
   function expand(){
    if(!entry.open){
     filters.opened.delete(key)
     if(wide?.matches&&reading.contains(content))reading.textContent=hint
     return
    }
    if(wide?.matches){
     if(reading.contains(content))return
     for(const item of results.querySelectorAll('details[open]'))if(item!==entry)item.open=false
     filters.opened.clear()
     reading.dataset.report=key
     reading.replaceChildren()
     el(reading,'small',r.label+' · '+r.kind+' · '+(r.author||''))
     el(reading,'h2',r.title)
     reading.append(content)
     reading.scrollTop=0
    }
    filters.opened.add(key)
    if(content.childElementCount)return
    if(r.via)el(content,'small',r.via+' 접수 → 사장실 전달')
    if(!r.parts.length)el(content,'p','아직 제출된 결과가 없어요.')
    for(const [label,body] of r.parts){
     el(content,'strong',label)
     el(content,'pre',body)
    }
    if(r.parts.length){
     const report=[r.title,r.label+' · '+r.kind,r.author,r.status,r.at&&date(r.at),...r.parts.map(([label,body])=>label+'\n'+body)].filter(Boolean).join('\n\n')
     el(content,'button','보고서 복사').onclick=async()=>{
      try{await navigator.clipboard.writeText(report);say('보고서를 복사했어요.')}catch{say('복사 권한을 확인하세요.')}
     }
     el(content,'button','텍스트 저장').onclick=()=>{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob(['\uFEFF',report],{type:'text/plain;charset=utf-8'}))
      a.download='SetTalk-'+(r.at||Date.now())+'.txt'
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
     }
    }
    if(r.control&&inbox.grant){
     const {version,action,priority}=r.control
     if(priority){
      const label=priority==='urgent'?'우선 배정':'일반 순서로 변경'
      const order=el(content,'button',label)
      order.disabled=queued('approve',version)
      order.onclick=async()=>{if(await decision(r.title+' · '+label+'할까요? 진행 중인 호출은 유지됩니다.'))send('approve',scoped(priority,{key:r.key,version},r.office),order)}
     }
     const label=action==='resume'?'업무 재개':'새 배정 일시 정지'
     const btn=el(content,'button',label)
     btn.disabled=queued('approve',version)
     if(btn.disabled)btn.textContent='PC에 전달 대기'
     btn.onclick=async()=>{if(await decision(r.title+' · '+label+'할까요? 이미 전달한 요청은 끝날 수 있어요.'))send('approve',scoped(action,{key:r.key,version},r.office),btn)}
    }
    if(r.version&&inbox.grant)review(content,r)
   }
   entry.ontoggle=()=>{if(entry.isConnected)expand()}
   if(filters.opened.has(key)){entry.open=true;expand()}
  }
 }
 render()
}

function paint(){
 clearImages()
 const work=cache.work||{},p=work.pilot
 if(tab===3&&view.querySelector('.projectOptions')?.contains?.(document.activeElement)&&channel()?.staff.team.some(a=>a.id===current)&&!channel().active)return
 if(!channel()){
  space='main';current='';msg.value=''
 }
 const {staff,room=[],talk=[]}=channel()
 const prev=tab===3&&view.querySelector('.messages')
 const offset=prev&&prev.dataset.room===current&&prev.scrollHeight-prev.scrollTop-prev.clientHeight>40?prev.scrollTop:null
 tabs.forEach((b,i)=>b.classList.toggle('on',i===tab))
 view.replaceChildren()
 if(!staff)return
 if(tabs.length>=4)form.hidden=true
 $('title').textContent=tab===4?'전체 업무 보고':selectedOffice()?.title||staff.title
 if(tab===4)return showInbox(work.inbox)
 if(work.inbox?.grant)chooseOffice(work.inbox)
 if(tab===3&&tabs.length>=4){
  who.replaceChildren(new Option('팀 채팅','team'))
  for(const a of staff.team)who.add(new Option(a.name,a.id))
 }
 if(tab===0&&space!=='main'){
  const o=selectedOffice()
  const n=card(o.title+' · 진행 상황')
  const active=o.rows.find(r=>r.key==='dev:'+o.chat.active)
  if(active){el(n,'strong',active.title);el(n,'p',active.status)}
  el(n,'p',staff.off?'퇴근 중 · PC에서 출근 후 지시하세요.':o.chat.active?'개발 프로젝트 진행 중 · 업무 보고에서 결과를 확인하세요.':'채팅에서 담당자를 선택하고 프로젝트를 지시하세요.')
  el(n,'button','업무 보고 보기','primary').onclick=()=>{filters.office=o.id;filters.kind=filters.query='';filters.urgent=false;navigate(4)}
  showCommands()
  return
 }
 if(tab===3){
  chatRooms(staff,room,talk)
  const log=view.querySelector('.messages')
  if(log){log.dataset.room=current;if(offset!==null)log.scrollTop=offset}
  return
 }
 if(tab===1){
  for(const r of room.filter(m=>!m.employee).reverse()){const n=card(r.by+' → '+r.to);el(n,'small',date(r.time)+' · '+(r.topic?r.topic+' · ':'')+r.status);if(r.handoff)el(n,'p',r.handoff);if(r.issue)el(n,'strong',r.issue);el(n,'p',r.text);if(r.reply)el(n,'pre',r.reply)}
  if(!view.childElementCount)card('아직 직원 간 대화가 없어요.')
 }else if(tab===2){
  const map=new Map(staff.team.map(a=>[a.id,a.name]))
  for(const a of staff.team){const n=card(a.name+' · '+(a.rank||a.role));el(n,'small',a.online?'최근 접속':'접속 대기');el(n,'p',[a.role,map.get(a.parent)&&'직속 상사 '+map.get(a.parent),a.lastReplyAt&&'마지막 답장 '+date(a.lastReplyAt)].filter(Boolean).join(' · '))}
 }else{
  const alerts=work.alerts||[]
  const failures=commands.filter(q=>q.result?.startsWith('확인 필요')).slice(0,2)
  if(alerts.length||failures.length||p?.version&&!p.approved){
   const focus=card('먼저 확인할 일');focus.classList.add('focus')
   for(const a of alerts){el(focus,'strong',a.title);el(focus,'p',a.detail)}
   for(const f of failures)el(focus,'p',date(f.created)+' · '+f.result)
   if(p?.version&&!p.approved)el(focus,'strong',queued('approve',p.version)?'승인 요청 전달 대기':'검수 완료 · 아래 원고를 확인하고 승인하세요.')
  }
  if(p){
   const n=card(p.title);for(const j of p.waiting)if(!alerts.some(a=>a.detail===j[1]))el(n,'p',j.join(' · '))
   if(p.assist)el(n,'small',(p.sourceCount!==undefined?'공개 자료 '+p.sourceCount+'건 · ':'')+'추가 배정 '+p.assist.used+'/'+p.assist.limit+' · 질문과 위임 '+p.assist.questions+'/6')
   if(p.summary)row(n,'경영실 조사 요약',p.summary)
   for(const s of p.steps){
    row(n,s.name+' · '+s.status,[s.issue,s.output].filter(Boolean).join('\n'))
    if(s.slides?.length)row(n,'인스타 카드 문구',s.slides.map(v=>v.number+'장 '+v.title+'\n'+v.copy).join('\n\n'))
   }
   if(p.card){
    const load=el(n,'button','인스타 이미지 5장 보기')
    load.onclick=async()=>{
     load.disabled=true
     clearImages()
     const controller=images=new AbortController()
     const loaded=[]
     try{for(let i=0;i<5;i++){
      const blob=await api.image('/cards/'+p.card+'_'+i,undefined,controller.signal)
      if(controller.signal.aborted)return
      const img=el(n,'img');img.alt='카드 '+(i+1);img.src=URL.createObjectURL(blob);loaded.push(img)
      const release=()=>{URL.revokeObjectURL(img.src);controller.signal.removeEventListener('abort',release)}
      img.onload=img.onerror=release
      controller.signal.addEventListener('abort',release,{once:true})
     }}catch(e){
      if(controller.signal.aborted)return
      controller.abort()
      for(const img of loaded)img.remove()
      say(e.message);load.disabled=false
     }
    }
   }
   if(p.version&&!p.approved&&!queued('approve',p.version)){const b=el(n,'button','검수한 원고 승인','primary');b.onclick=async()=>{if(await decision('이 버전의 원고를 승인할까요? 자동 게시되지 않습니다.'))send('approve',{id:p.id,version:p.version},b)}}
   if(p.approved)el(n,'strong',p.posted?'게시 완료':'승인 완료')
  }else if(queued('start')){card('소재 조사 요청 전달 대기')}else if(work.ready){
   const n=card('새 프로젝트'),b=el(n,'button','IT 소재 자동 조사 시작','primary')
   b.onclick=async()=>{if(await decision('저장된 팀으로 조사와 초안 작성을 시작할까요?'))send('start',{focus:'IT'},b)}
  }else el(card('자동 조사 준비'),'p','노트북 협업실에서 팀 배정을 먼저 저장하세요.')
  showCommands()
 }
}
function showCommands(){
 const box=card('보낸 요청'),items=commands.filter(belongs)
 if(!items.length)el(box,'p','아직 보낸 요청이 없어요.')
 for(const q of items)row(box,(q.result||'노트북 전달 대기')+' · '+date(q.created),q.body?.text||(q.body?.action==='urgent'?'우선 배정':q.body?.action==='normal'?'일반 순서로 변경':q.body?.action==='pause'?'일시 정지':q.body?.action==='resume'?'업무 재개':q.body?.action==='accept'?'결과 승인':({approve:'원고 승인',start:'소재 조사'})[q.kind]))
}
let refreshPending=false
async function refresh(){
 if(!api||leaving)return
 if(busy){refreshPending=true;return}
 refreshPending=false
 clearTimeout(timer);busy=true
 try{
  const [meta,info]=await Promise.all([
   api('st_sections?select=slot,stamp'),
   api('st_commands?select=id,finished&order=created.desc&limit=16')
  ])
  if(leaving)return
  const changed=meta.filter(x=>x.stamp!==stamps[x.slot]&&x.slot!=='pulse')
  if(changed.length){
   const rows=await api('st_sections?slot=in.('+changed.map(x=>x.slot).join(',')+')&select=slot,stamp,payload')
   for(const r of rows){cache[r.slot]=r.payload;stamps[r.slot]=r.stamp}
  }
  if(leaving)return
  for(const slot of Object.keys(cache))if(!meta.some(x=>x.slot===slot)){
   delete cache[slot];delete stamps[slot];changed.push({slot})
   if(slot==='staff'){who.replaceChildren();$('title').textContent='내 사무실'}
  }
  alertInbox(cache.work?.inbox)
  const pulse=meta.find(x=>x.slot==='pulse')?.stamp
  $('status').textContent=!pulse?'노트북에서 동기화를 켜 주세요.':(Date.now()-Date.parse(pulse)>120000?'노트북 연결 대기':channel()?.staff?.off?'퇴근 중':'노트북 연결됨')+' · 마지막 동기화 '+date(pulse)
  const waiting=info.filter(x=>!x.finished).length
  if(waiting)$('status').textContent+=' · 최근 요청 중 처리 대기 '+waiting+'건'
  const prev=who.value
  if(space==='main'&&cache.staff&&changed.some(x=>x.slot==='staff')){
   $('title').textContent=cache.staff.title
   who.replaceChildren(new Option('업무를 맡길 직원 선택',''))
   who.add(new Option('팀 채팅','team'))
   for(const a of cache.staff.team)who.add(new Option(a.name+' · '+a.role,a.id))
   who.value=prev
  }
  if(tabs.length<4)form.hidden=!cache.staff?.team.length
  const sig=JSON.stringify(info),updated=signature!==sig
  if(updated){commands=await api('st_commands?select=body,result,created,kind&order=created.desc&limit=16');signature=sig}
  if(leaving)return
  if(tab===4){
   if(updated||changed.some(x=>x.slot==='work')||!view.childElementCount){
    const search=view.querySelector('input[type=search]')
    const focus=search&&document.activeElement===search
    const start=search?.selectionStart,end=search?.selectionEnd
    const old=view.querySelector('.reading'),listOffset=view.querySelector('.reportList')?.scrollTop
    paint()
    const nextReading=view.querySelector('.reading'),nextList=view.querySelector('.reportList')
    if(nextList&&listOffset)nextList.scrollTop=listOffset
    if(old?.dataset?.report&&old.dataset.report===nextReading?.dataset?.report)nextReading.scrollTop=old.scrollTop
    if(focus){
     const next=view.querySelector('input[type=search]')
     next?.focus({preventScroll:true});next?.setSelectionRange(start,end)
    }
   }
  }else if(updated||changed.some(x=>x.slot==='work')||changed.some(x=>tab===3?true:tab===0?x.slot==='work':tab===1?['room','talk'].includes(x.slot):x.slot==='staff'))paint()
 }catch(e){$('status').textContent='동기화 중단 · '+e.message;if(e.expired||[401,403].includes(e.status))$('exit').click()}
 finally{busy=false;if(!leaving)timer=setTimeout(refresh,refreshPending?0:document.hidden?90000:15000)}
}
globalThis.addEventListener?.('online',()=>{if(api&&!leaving)refresh()})
globalThis.addEventListener?.('offline',()=>{if(api)$('status').textContent='인터넷 연결 끊김 · 마지막 동기화 자료입니다.'})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
// Discard pre-4.3.1 persistent credentials. Sessions live only in this page.
try{localStorage.removeItem('settalkAuth')}catch{say('브라우저에서 이전 로그인 데이터를 삭제해 주세요.')}

let deciding=false
async function decision(label,limit=0){
 if(deciding)return ''
 deciding=true
 const session=api,office=space,recipient=current
 const dialog=document.createElement('dialog')
 document.body.append(dialog)
 el(dialog,'p',label)
 const field=limit?el(dialog,'textarea'):null
 if(field)field.maxLength=limit
 try{
  const answer=await new Promise(resolve=>{
   el(dialog,'button','취소').onclick=()=>resolve('')
   el(dialog,'button','확인','primary').onclick=()=>resolve(field?field.value:true)
   dialog.oncancel=()=>resolve('')
   dialog.showModal()
   field?.focus()
  })
  return session===api&&office===space&&recipient===current?answer:''
 }finally{dialog.remove();deciding=false}
}
