import {client,login} from './net.mjs'
const $=id=>document.getElementById(id),view=$('view'),form=$('ask'),who=form.querySelector('select'),msg=form.querySelector('textarea')
let api,tab=0,busy=false,timer,commands=[],cache={},stamps={},signature='',notice
function say(t){clearTimeout(notice);$('note').textContent=t;notice=setTimeout(()=>$('note').textContent='',6000)}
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
 clearImages()
 clearTimeout(timer)
 $('main').hidden=$('exit').hidden=true
 $('title').textContent='내 사무실'
 const prior=api
 api=null
 say('로그아웃 중…')
 try{await prior.logout()}catch{alert('기기에서 로그아웃했지만 서버 세션 종료는 확인하지 못했어요.')}
 location.reload()
}
function el(parent,tag,text,cls){const n=document.createElement(tag);n.textContent=text||'';if(cls)n.className=cls;parent.append(n);return n}
function card(title){const n=el(view,'article','','card');el(n,'h2',title);return n}
function row(box,title,detail){const d=el(box,'details');el(d,'summary',title);el(d,'pre',detail||'아직 답변이 없어요.')}
const date=v=>new Date(v).toLocaleString('ko-KR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
const inflight=new Set()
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
  if(kind==='ask'&&msg.value.trim()===body.text&&who.value===body.to&&(current===body.to||tabs.length<4))msg.value=''
  if(kind==='ask'&&drafts.get(body.to)?.trim()===body.text)drafts.delete(body.to)
  if(kind!=='ask'||tab===3){commands.unshift({kind,body,created:new Date().toISOString()});paint()}
  await refresh()
 }catch(e){if(e.status===409){sessionStorage.removeItem(token);say('이미 접수된 요청입니다.');await refresh()}else say(e.message)}
 finally{inflight.delete(kind);btn.disabled=false}
}
form.onsubmit=e=>{
 e.preventDefault()
 const body={text:msg.value.trim(),to:who.value}
 if(!body.text||!body.to)return
 if(body.to==='team'&&/^@(?:전체|all)(?=[\s,!?，。]|$)/i.test(body.text)){
  const people=cache.staff.team.filter(a=>a.ready)
  if(!people.length)return say('답장 가능한 직원이 없어요. PC 연결을 확인하세요.')
  if(!confirm(people.map(a=>a.name).join(', ')+'에게 각각 답장을 요청할까요? 직원별로 AI 구독 사용량이 차감될 수 있어요.'))return
  body.targets=people.map(a=>a.id)
 }
 send('ask',body,form.querySelector('button'))
}
const tabs=[...document.querySelectorAll('nav button')]
const drafts=new Map()
let current=''
if(tabs.length>=4)tab=3
function navigate(i,id=''){
 if(current)drafts.set(current,msg.value)
 tab=i;current=id;msg.value=drafts.get(id)||''
 paint()
}
function chatRooms(staff,room,talk){
 const list=[{id:'team',name:'팀 채팅',role:'전체 직원'},...staff.team]
 const selected=list.find(a=>a.id===current)
 const history=id=>id==='team'?talk.filter(m=>m.public===true):room.filter(m=>m.employee===id)
 const pending=id=>commands.filter(c=>c.kind==='ask'&&c.body?.to===id&&(!c.result||c.result.startsWith('확인 필요')))
 if(!selected){
  current=''
  for(const a of list){
   const b=el(view,'button','','thread'),last=history(a.id).at(-1),q=pending(a.id)[0]
   el(b,'span',a.id==='team'?'#':a.name.slice(0,1),'avatar')
   const line=el(b,'div')
   el(line,'b',a.name)
   el(line,'small',!q?(last?.reply||last?.text||a.role):(q.result||'전달 대기')+' · '+q.body.text)
   if(a.id!=='team')el(b,'small',a.online?'접속 중':'대기',a.online?'online':'')
   b.onclick=()=>navigate(3,a.id)
  }
  return
 }
 form.hidden=false;who.value=current
 const head=el(view,'div','','roomTitle')
 el(head,'button','‹ 목록').onclick=()=>navigate(3)
 el(head,'b',selected.name)
 const log=el(view,'div','','messages')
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
tabs.forEach((b,i)=>b.onclick=()=>navigate(i))
const filters={office:'',kind:'',query:'',urgent:false,opened:new Set()}
function showInbox(inbox){
 const panel=card('업무 보고')
 if(!inbox){
  el(panel,'p','PC의 기기 연결 · 백업 → 노트북 · 모바일 동기화에서 전체 업무 보고 동기화를 켜 주세요. 동기화가 끝나면 여기에 표시돼요.')
  return
 }
 for(const warning of inbox.warnings||[])el(panel,'p',warning)
 const list=inbox.offices.flatMap(o=>o.rows.map(r=>({...r,office:o.id,label:o.title})))
 list.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.at-a.at)
 const controls=el(panel,'div','','reportFilters')
 const results=el(view,'div','','reportList')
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
 const urgent=el(bar,'button'),count=el(bar,'small')
 urgent.onclick=()=>{filters.urgent=!filters.urgent;render()}
 function render(){
  results.replaceChildren()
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
    if(!entry.open){filters.opened.delete(key);return}
    filters.opened.add(key)
    if(content.childElementCount)return
    if(r.via)el(content,'small',r.via+' 접수 → 사장실 전달')
    if(!r.parts.length)el(content,'p','아직 제출된 결과가 없어요.')
    for(const [label,body] of r.parts){
     el(content,'strong',label)
     el(content,'pre',body)
    }
   }
   entry.ontoggle=()=>{if(entry.isConnected)expand()}
   if(filters.opened.has(key)){entry.open=true;expand()}
  }
 }
 render()
}

function paint(){
 clearImages()
 const {staff,room=[],talk=[],work={}}=cache,p=work.pilot
 const prev=tab===3&&view.querySelector('.messages')
 const offset=prev&&prev.dataset.room===current&&prev.scrollHeight-prev.scrollTop-prev.clientHeight>40?prev.scrollTop:null
 tabs.forEach((b,i)=>b.classList.toggle('on',i===tab))
 view.replaceChildren()
 if(!staff)return
 if(tabs.length>=4)form.hidden=true
 if(tab===4)return showInbox(work.inbox)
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
   if(p.version&&!p.approved&&!queued('approve',p.version)){const b=el(n,'button','검수한 원고 승인','primary');b.onclick=()=>{if(confirm('이 버전의 원고를 승인할까요? 자동 게시되지 않습니다.'))send('approve',{id:p.id,version:p.version},b)}}
   if(p.approved)el(n,'strong',p.posted?'게시 완료':'승인 완료')
  }else if(queued('start')){card('소재 조사 요청 전달 대기')}else if(work.ready){
   const n=card('새 프로젝트'),b=el(n,'button','IT 소재 자동 조사 시작','primary')
   b.onclick=()=>{if(confirm('저장된 팀으로 조사와 초안 작성을 시작할까요?'))send('start',{focus:'IT'},b)}
  }else el(card('자동 조사 준비'),'p','노트북 협업실에서 팀 배정을 먼저 저장하세요.')
  const box=card('보낸 요청')
  if(!commands.length)el(box,'p','아직 보낸 요청이 없어요.')
  for(const q of commands)row(box,(q.result||'노트북 전달 대기')+' · '+date(q.created),q.body?.text||({approve:'원고 승인',start:'소재 조사'})[q.kind])
 }
}
async function refresh(){
 if(busy||!api)return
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
  const pulse=meta.find(x=>x.slot==='pulse')?.stamp
  $('status').textContent=!pulse?'노트북에서 동기화를 켜 주세요.':(Date.now()-Date.parse(pulse)>120000?'노트북 연결 대기':cache.staff?.off?'퇴근 중':'노트북 연결됨')+' · 마지막 동기화 '+date(pulse)
  const prev=who.value
  if(cache.staff&&changed.some(x=>x.slot==='staff')){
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
   if(changed.some(x=>x.slot==='work')||!view.childElementCount){
    const search=view.querySelector('input[type=search]')
    const focus=search&&document.activeElement===search
    const start=search?.selectionStart,end=search?.selectionEnd
    paint()
    if(focus){
     const next=view.querySelector('input[type=search]')
     next?.focus({preventScroll:true});next?.setSelectionRange(start,end)
    }
   }
  }else if(updated||changed.some(x=>tab===3?true:tab===0?x.slot==='work':tab===1?['room','talk'].includes(x.slot):x.slot==='staff'))paint()
 }catch(e){$('status').textContent='동기화 중단 · '+e.message;if(e.expired||[401,403].includes(e.status))$('exit').click()}
 finally{busy=false;if(!leaving)timer=setTimeout(refresh,document.hidden?90000:15000)}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
// Discard pre-4.3.1 persistent credentials. Sessions live only in this page.
try{localStorage.removeItem('settalkAuth')}catch{say('브라우저에서 이전 로그인 데이터를 삭제해 주세요.')}
