function staffRank(a){
 const previous=state.org||{}
 const initialAgents=team.filter(a=>a.kind==='guest')
 const gem=initialAgents.find(a=>a.provider==='agy'&&/neon/.test(a.config?.model))||initialAgents.find(a=>a.provider==='agy')
 const gpt=initialAgents.find(a=>a.provider==='codex')
 return previous[a.id]?.rank||(a.kind!=='guest'?'직원':a===gem&&!Object.values(previous).some(t=>t.rank==='총괄이사')?'총괄이사':a===gpt&&!Object.values(previous).some(t=>t.rank==='운영이사')?'운영이사':!['codex','agy'].includes(a.provider)&&!a.chatVersion?'팀장':'직원')
}
// One settings form shared by the directory, company menu and office.
const workAreas=[4,8,1,2,6]
function staffPresence(a){
 if(!a||state.off||!connected(a))return 'offline'
 return ['doing','cooperating'].includes(status(a))?'busy':'online'
}
function presenceName(a){
 return {busy:'업무 중',online:'접속 중',offline:state.off?'퇴근':'접속 대기'}[staffPresence(a)]
}
function seatStatus(a){
 const name=a.kind==='chief'?'대표':a.name
 const stateName=a.kind==='chief'?'사장실':state.off?'퇴근':a.kind==='guest'?presenceName(a):duty(a)
 const tone=a.kind==='chief'?'chief':a.kind==='guest'?({online:'idle',busy:'doing',offline:'off'})[staffPresence(a)]:state.off?'off':status(a)
 return {tone,stateName,title:name+' · '+(a.channel||a.role||'')+' · '+stateName}
}
function namePlate(a,i){
 const {tone,stateName,title}=seatStatus(a)
 const lead=staffRank(a)==='팀장',pod=teamSeats[i]
 const parent=team.find(t=>t.id===state.org?.[a.id]?.parent)
 const auto=pod&&!lead&&!parent
 const reports=lead?team.filter(t=>state.org?.[t.id]?.parent===a.id).map(t=>t.name):[]
 const badge=lead?'<em>팀장'+(reports.length?' '+reports.length:'')+'</em>':auto?'<em>자동 배치</em>':''
 const nearby=lead&&pod?pod.members.map(j=>visibleTeam[j]).filter(t=>!state.org?.[t.id]?.parent).map(t=>t.name):[]
 const info=lead?' · 직속 직원 '+(reports.join(', ')||'없음')+(nearby.length?' · 자동 배치 '+nearby.join(', '):''):parent?' · '+parent.name+' 직속':auto?' · '+visibleTeam[pod.lead].name+' 아래 자동 배치 (직속 미지정)':''
 const tint=pod?' style="--team-color:'+pod.tint+'"':''
 const role=a.kind==='chief'?'사장실':a.channel||a.role||kindLabel(a)
 return '<button class="seat '+(lead?'teamHead ':'')+(jobFor(a)?'working ':'')+(dm===a.id?'chosen':'')+'"'+tint+' data-i="'+i+'" aria-label="'+esc((lead?'팀장 · ':'')+title+info)+'" title="'+esc((lead?'팀장 · ':'')+title+info)+'"><span><i class="signal '+esc(tone)+'" title="'+esc(stateName)+'"></i>'+badge+'<b>'+esc(a.name)+'</b>'+(lead&&role==='팀장'?'':'<small>'+esc(role)+'</small>')+'</span></button>'
}
function suggestArea(a,rank,role){
 if(/비서|일정 관리|secretary/i.test(role))return 8
 if(devMode)return /디자인|UX|UI/i.test(role)?6:/검토|QA|품질|테스트/i.test(role)?4:/기획|PM/i.test(role)?1:2
 const n=a.initialName||a.name
 if(rank.endsWith('이사'))return 4
 if(rank==='팀장'&&a.channel)return a.channel==='인스타그램'?6:2
 const task=state.pilot&&!state.pilot.archived?state.pilot.steps.findIndex(t=>t.id===a.id):-1
 if(task>=0)return [1,2,2,6,4,4][task]
 if(/인스타|카드뉴스|SNS|디자인|비주얼|이미지/i.test(role))return 6
 if(/블로그|SEO|네이버|에디터|집필/i.test(role))return 2
 if(/검토|검수|정산|수익|품질/.test(role))return 4
 if(/조사|소싱|상품|리서치/.test(role))return 1
 if(/총괄|운영|비서|일정/.test(role))return 4
 if(/버드|bird/i.test(n))return 2
 if(/gemini|제미나이/i.test(n))return 2
 if(/muse|뮤즈|박춘수/i.test(n))return 6
 if(/pickle|피클|병민/i.test(n))return 1
 return a.level
}
function staffHub(focusId){
 if(!state)return
 show('직원 관리','<form id="crew" novalidate><div class="crewTools"><input type="search" placeholder="이름, 역할, 부서 검색" aria-label="조직원 검색"><button type="button" id="addCrew">＋ 직원</button></div><div class="clockRow"><div id="crewSummary"></div><button type="button" id="crewClock">일괄 출근</button></div><div id="crewClockNote" role="status"></div><div id="crewList"></div><details id="crewMore"><summary>팀 설정과 연결 관리</summary><button type="button" id="suggestArea">추천 배치</button><label>업무 기본 팀장<select id="defaultLeader"></select></label><div id="localConnections"></div></details><div class="crewFoot"><span id="crewNotice" role="status"></span><button class="primary">변경 저장</button></div></form>')
 const form=$('crew'),note=$('crewNotice'),box=$('crewList'),lead=$('defaultLeader'),search=form.querySelector('[type=search]')
 const rows=[],ranks=['총괄이사','운영이사','팀장','직원']
 const previous=state.org||{}
 if(isDesktopPC){
  const row=put($('crewMore'),'div','')
  activityButton(row,'로그인 · 재연결',showSubscriptions)
  activityButton(row,'규칙과 기억',()=>rulesHub().catch(err))
  const group=put($('crew'),'details','')
  $('crewSummary').parentElement.after(group)
  put(group,'summary','연결 상태와 조치')
  for(const a of team.filter(x=>x.kind==='guest')){
   const status=staffPresence(a),line=put(group,'div','')
   const c=state.cards.find(c=>c.assignee===a.id&&c.stage!=='done')
   put(line,'span',a.name+' · '+({online:'준비됨',offline:'조치 필요',busy:'작업 중'})[status]+(status==='busy'&&c?' · '+(c.run?.phase||c.project):''))
   if(status==='offline')activityButton(line,state.off?'출퇴근 관리':'연결 확인',()=>state.off&&$('companyBtn')?$('companyBtn').click():showSubscriptions())
  }
 }
 const guess=staffRank
 let old=new Map(),dirty=false
 try{old=new Map(JSON.parse(localStorage.getItem('settalk-display-names-v1:'+state.officeCode)||'[]'))}catch{}
 const signature=()=>JSON.stringify([lead.value,rows.map(x=>[x.name.value.trim(),x.role.value.trim(),x.level.value,x.rank.value,x.parent.value,x.guide.value.trim(),x.pref?.()])])
 let baseline
 const setDirty=()=>{dirty=baseline!==signature()||rows.some(x=>x.memory?.draft());discard.hidden=!dirty;note.textContent=dirty?'저장 전 변경 사항이 있어요.':''}
 const leave=fn=>()=>{
  if(form.querySelector('.crewFoot .primary').disabled)return
  if(dirty){
   note.textContent='변경 내용을 먼저 저장하거나 취소해 주세요.'
   discard.hidden=false
   return
  }
  panel?.restoreList();fn()
 }
 const discard=put(form.querySelector('.crewFoot'),'button','변경 취소')
 discard.type='button';discard.hidden=true
 discard.onclick=()=>{panel?.restoreList();staffHub()}
 const button=(el,t,fn)=>{const b=put(el,'button',t);b.type='button';b.onclick=leave(fn);return b}
 if(admin()){
  const rename=button(form,'팀(방) 추가 · 이름 변경',()=>editAreaNames(0,true))
  rename.className='areaEditLink';box.before(rename)
 }
 if(isDesktopPC&&admin())button(form.querySelector('.crewTools'),'AI 연결 상태',showSubscriptions)
 $('addCrew').onclick=leave(()=>hireStaff())
 memberOptions(lead,0,'업무마다 선택');lead.value=state.leader||''
 for(const a of [...apiSeats,...instantSeats()])button($('localConnections'),a.name+' · 연결 관리',engineMenu)
 if(state.pending.length)button($('localConnections'),'초대 대기 '+state.pending.length+'명 관리',()=>add())
 const make=(el,t,tag='input')=>{const label=put(el,'label',t);const f=put(label,tag,'');return f}
 for(const a of [...team].sort((a,b)=>ranks.indexOf(guess(a))-ranks.indexOf(guess(b)))){
  const card=put(box,'div','','crewCard'),top=put(card,'div','','crewTitle')
  top.tabIndex=0;top.setAttribute('role','button');top.setAttribute('aria-haspopup','dialog')
  top.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();top.click()}}
  if(box.childElementCount<=8)officeMotion.enter(card,0,12,(box.childElementCount-1)*23)
  const avatar=put(top,'img','');avatar.src=staffImage(a);avatar.alt='';avatar.dataset.staffPortrait=a.id
  const txt=put(top,'div',''),head=put(txt,'strong',''),sub=put(txt,'small','')
  if(replyPeriod(a)){
   const note=put(txt,'small','','replyAge')
   note.dataset.replyAge=a.id
  }
  const signal=put(top,'span','','personState')
  signal.dataset.staffState=a.id
  const body=put(card,'div','','crewBody'),grid=put(body,'div','','crewGrid')
  if(admin()&&['browser','dot'].includes(a.provider))portraitPicker(body,async portrait=>{
   await api('portrait',{id:a.id,portrait});avatar.src=portrait;await refresh()
  })
  const name=make(grid,'이름'),role=make(grid,a.channel?'세부 역할':'역할'),level=make(grid,'소속 팀(방)','select'),rank=make(grid,'직급','select')
  name.value=old.get(a.id)||a.name;name.maxLength=10;role.value=a.role;role.maxLength=40
  name.required=role.required=true


  for(const n of workAreas)level.add(new Option(levels[n],n,false,n===a.level))
  for(const r of ranks)rank.add(new Option(r,r,false,r===guess(a)))
  const parent=make(grid,'직속 상급자','select')
  const source=put(grid,'div','','crewSource');put(source,'small','연결');put(source,'strong',kindLabel(a))
  const mandate=state.huddle?.staff.find(person=>person.id===a.id)?.mandate
  if(mandate){
   const duty=put(body,'div','','crewSource')
   put(duty,'strong',devMode?'개발 담당':'수익 파이프라인 담당')
   put(duty,'small',mandate)
  }
  const pref=isDesktopPC&&a.kind==='guest'&&['agy','codex'].includes(a.provider)
   ?seatModelPicker(put(body,'div',''),a,card)
   :a.config&&a.catalog?.length?controls(put(body,'div','','crewGrid'),{...a,name:a.provider==='agy'?'Gemini':a.provider==='codex'?'GPT':a.name}):null
  const guide=make(body,'개인 업무지침 · 하네스','textarea')
  guide.maxLength=1500;guide.rows=5;guide.value=previous[a.id]?.guide||''
  guide.placeholder='담당 범위와 검토 기준을 입력하세요.'
  const count=put(body,'small','')
  guide.oninput=()=>{count.textContent=guide.value.length+' / 1500자 · 다음 요청부터 적용'}
  guide.oninput()
  const memory=isDesktopPC&&a.kind==='guest'?secretaryUI.memories(body,a,setDirty):null
  const actions=put(body,'div','','crewActions')
  if(isDesktopPC&&a.kind==='guest'&&['codex','agy'].includes(a.provider)&&!connected(a))button(actions,'이 PC에서 연결',()=>connectHire(a))
  if(isDesktopPC&&a.kind==='guest'&&['browser','dot'].includes(a.provider))button(actions,'업무함 재연결',async()=>{
   try{
    const base=devMode?location.origin:(await localAction('devices')).origin||location.origin
    if(!await inlineCheck(a.name+' 전용 링크를 재발급할까요? 이전 링크는 만료됩니다.'+(base===location.origin?' 이 PC에서만 열립니다.':'')))return
    const data=await api('relink',{id:a.id,expectedOffice:state.officeCode})
    hireResult({...a,...data})
   }catch(e){note.textContent=e.message}
  })
  if(a.kind==='guest')button(actions,'대화',()=>openChat(a.id))
  if(a.kind==='guest'&&!a.config)button(actions,'업무함 확인',()=>window.crewInbox?window.crewInbox(a):automatic(a))
  button(actions,'내보내기',async()=>{
   if(!await inlineCheck(a.name+' 직원을 내보낼까요?'))return
   try{await api('remove',{id:a.id});await refresh();staffHub()}catch(e){note.textContent=e.message}
  }).className='kick'
  const x={a,card,head,sub,name,role,level,rank,parent,guide,pref,memory}
  rows.push(x)
  top.onclick=e=>{e.preventDefault();if(!panel)detail(x)}
 }
 function sync(first=false){
  for(const x of rows){
   const {a,rank,parent}=x
   const oldValue=first?previous[a.id]?.parent:parent.value
   parent.replaceChildren(new Option('대표 직속',''))
   for(const y of rows)if(x!==y&&(rank.value==='직원'&&y.rank.value==='팀장'||!rank.value.endsWith('이사')&&y.rank.value.endsWith('이사')))parent.add(new Option(y.name.value,y.a.id))
   if([...parent.options].some(o=>o.value===oldValue))parent.value=oldValue
   parent.disabled=rank.value.endsWith('이사')
   x.head.textContent=x.name.value+' · '+(x.a.channel||x.role.value)
   x.sub.textContent=[levels[x.level.value],rank.value===x.role.value?'':rank.value,parent.value?parent.selectedOptions[0].text+' 직속':'',x.pref?.()?.model].filter(Boolean).join('  ·  ')
   if(rank.value==='팀장'){
    const direct=rows.filter(y=>(first?previous[y.a.id]?.parent:y.parent.value)===a.id)
    x.sub.textContent+=' · 직속 직원 '+(direct.map(y=>y.name.value).join(', ')||'없음')
   }
   const option=[...lead.options].find(o=>o.value===a.id)
   if(option)option.text=x.name.value+' · '+(x.a.channel||x.role.value)
  }
 }
 sync(true);updateCrewState()
 baseline=signature()
 const groups=workAreas.map(n=>{
  const group=put(box,'div','','crewGroup')
  group.dataset.area=n
  const header=put(group,'div','','groupHead')
  const toggle=put(header,'button','')
  toggle.type='button';toggle.setAttribute('aria-expanded','true')
  const add=button(header,'＋ 직원 추가',()=>hireStaff('codex',null,n))
  add.setAttribute('aria-label',levels[n]+' 직원 추가')
  const members=put(group,'div','','groupMembers')
  toggle.onclick=()=>{
   members.hidden=!members.hidden
   toggle.setAttribute('aria-expanded',String(!members.hidden))
  }
  return {n,group,toggle,members}
 })
 function regroup(){
  for(const {n,toggle,members} of groups){
   const list=rows.filter(x=>+x.level.value===n)
   toggle.textContent=levels[n]+' · '+list.length+'명'
   members.replaceChildren(...list.map(x=>x.card))
  }
  search.oninput()
 }
 let panel
 function detail(x){
  if(panel||form.querySelector('.crewFoot .primary').disabled)return
  const scroll=modal.scrollTop
  panel=put(document.body,'dialog','','staffDetail')
  const bar=put(panel,'div','','detailTop')
  const back=put(bar,'button','‹ 직원 목록')
  put(bar,'strong',x.a.name+' · 직원 관리')
  panel.setAttribute('aria-label',x.a.name+' 직원 관리')
  panel.append(form)
  box.after(x.card)
  x.card.hidden=false
  x.card.setAttribute('open','')
  x.card.firstChild.tabIndex=-1
  x.card.dispatchEvent(new Event('staffedit'))
  const save=form.querySelector('.crewFoot .primary')
  save.textContent='저장하고 돌아가기'
  const restore=()=>{
   modal.querySelector('#error').before(form)
   x.card.removeAttribute('open')
   x.card.firstChild.tabIndex=0
   save.textContent='변경 저장'
   panel.close();panel.remove();panel=null
   regroup()
   modal.scrollTop=scroll
   x.card.firstChild.focus({preventScroll:true})
  }
  panel.restoreList=restore
  back.onclick=()=>{
   if(save.disabled)return
   restore()
   if(dirty)note.textContent='입력 내용 유지 중 · 저장하면 적용돼요.'
  }
  const outside=e=>{
   const r=panel.getBoundingClientRect()
   return e.target===panel&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)
  }
  let began=false
  panel.onpointerdown=e=>{began=outside(e)}
  panel.onclick=e=>{
   const dismiss=began&&e.target===panel&&outside(e)
   began=false
   if(dismiss)back.click()
  }
  panel.oncancel=e=>{e.preventDefault();back.click()}
  panel.showModal()
  panel.scrollTop=0
  x.name.focus({preventScroll:true})
 }
 modal.addEventListener('close',()=>{if(!modal.open&&panel){panel.close();panel.remove();panel=null}},{once:true})
 form.oninput=e=>{if(e.target!==search){sync();setDirty()}}
 form.onchange=e=>{
  const moved=rows.find(x=>x.level===e.target)
  if(moved){
   if(moved.rank.value==='팀장'){
    for(const x of rows)if(x.parent.value===moved.a.id)x.level.value=moved.level.value
    note.textContent='직속 직원도 같은 팀으로 이동해요.'
   }else if(rows.some(x=>x.a.id===moved.parent.value&&x.rank.value==='팀장'&&x.level.value!==moved.level.value)){
    moved.parent.value='';note.textContent='기존 팀장 배정을 해제했어요.'
   }
  }
  const child=rows.find(x=>x.parent===e.target&&x.rank.value==='직원')
  const boss=child&&rows.find(y=>y.a.id===child.parent.value&&y.rank.value==='팀장')
  if(boss){child.level.value=boss.level.value;note.textContent='팀장과 같은 부서에 배치했어요. 부서를 따로 바꾸면 직속 배정이 해제돼요.'}
  if(e.target!==search){sync();setDirty()}
 }
 const noMatch=put(box,'p','검색 결과가 없어요.','searchEmpty');noMatch.hidden=true
 search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()}
 search.oninput=()=>{
  const q=search.value.trim().toLowerCase()
  for(const x of rows)x.card.hidden=!(x.head.textContent+' '+x.sub.textContent).toLowerCase().includes(q)
  for(const {n,group,members,toggle} of groups){
   group.hidden=!!q&&!levels[n].toLowerCase().includes(q)&&!members.querySelector('.crewCard:not([hidden])')
   if(q&&!group.hidden&&members.hidden)toggle.click()
  }
  noMatch.hidden=groups.some(g=>!g.group.hidden)
 }
 regroup()
 $('suggestArea').onclick=()=>{
  let n=0
  const proposed=new Map(rows.map(x=>[x.a.id,suggestArea(x.a,x.rank.value,x.role.value)]))
  const leads=new Set(rows.filter(x=>x.rank.value==='팀장').map(x=>x.a.id))
  for(const x of rows){const to=proposed.get(leads.has(x.parent.value)?x.parent.value:x.a.id);if(+x.level.value!==to){x.level.value=to;n++}}
  sync();if(n)setDirty();note.textContent=n?n+'명 배치 변경 · 저장하면 적용돼요.':'현재 배치가 추천과 같아요.'
  search.value='';regroup()
 }
 $('close').onclick=leave(()=>modal.close())
 modal.oncancel=e=>{e.preventDefault();$('close').click()}
 if(!rows.length)form.querySelector('.crewFoot').hidden=true
 form.onsubmit=async e=>{
  e.preventDefault()
  const save=form.querySelector('.crewFoot .primary')
  if(save.disabled)return
  let memorySaved=false
  const org={},people=[],names=new Set(),bosses=new Set()
  try{
   if(!$('lookup').hidden)throw Error('연결을 확인한 뒤 다시 시도하세요.')
   for(const x of rows){
    const {a,name,rank,role,guide,parent,level,pref}=x
    const v=name.value.trim().normalize('NFC'),k=v.toLowerCase()
    if(!v||names.has(k)||!role.value.trim()||rank.value.endsWith('이사')&&bosses.has(rank.value)){
     if(panel&&!x.card.hasAttribute('open'))panel.restoreList()
     if(!panel)detail(x)
     const invalid=!role.value.trim()?role:name
     invalid.focus()
     throw Error(!v||!role.value.trim()?'이름과 역할을 입력하세요.':names.has(k)?'중복된 이름이에요.':rank.value+'는 한 명만 지정하세요.')
    }
    names.add(k);bosses.add(rank.value)
    people.push({id:a.id,previous:a.name,name:v,level:+level.value,role:role.value.trim(),config:pref?.()})
    org[a.id]={rank:rank.value,guide:guide?.value.trim()??previous[a.id]?.guide??'',parent:parent.value}
   }
   if(rows.some(x=>x.memory?.pending()))throw Error('직원 기억을 불러오거나 저장하는 중이에요. 잠시 후 다시 눌러 주세요.')
   const edits=rows.map(x=>x.memory?.draft()).filter(Boolean)
   const profileChanged=signature()!==baseline
   save.disabled=true;form.inert=true
   if(edits.length){
    const {saved}=await localAction('secretary',{op:'memory-batch',edits})
    for(const {owner,revision} of saved)rows.find(x=>x.a.id===owner).memory.commit(revision)
    memorySaved=true;setDirty()
   }
   if(profileChanged)await api('board',{action:'staff',people,leader:lead.value,org,staffVersion:stateAtOpen})
   localStorage.removeItem('settalk-display-names-v1:'+state.officeCode)
   dirty=false;baseline=signature()
   const inDetail=!!panel
   panel?.restoreList()
   await refresh();layout='';render()
   if(form.isConnected){
    if(inDetail){staffHub();$('crewNotice').textContent='저장 완료'}
    else modal.close()
   }
  }catch(ex){note.textContent=(memorySaved?'기억은 저장됐어요. 직원 정보 저장 실패 · ':'')+ex.message;save.disabled=false}
  finally{form.inert=false}
 }
 const stateAtOpen=state.staffVersion||0
 const selected=rows.find(x=>x.a.id===focusId);if(selected)detail(selected)
}
function updateCrewState(){
 for(const img of document.querySelectorAll('[data-staff-portrait]')){const member=team.find(a=>a.id===img.dataset.staffPortrait);if(member){const src=staffImage(member);if(img.getAttribute('src')!==src)img.src=src}}
 crewClock.paint()
 if($('crew'))paintReplies()
 for(const el of document.querySelectorAll('[data-staff-state]')){
  const a=team.find(t=>t.id===el.dataset.staffState)
  if(!a)continue
  const {tone,stateName}=seatStatus(a)
  el.dataset.presence=staffPresence(a);el.title=stateName
  const q=state.queue?.find(x=>x.id===a.id)
  const queueText=q?.waiting?(q.running?'업무 중 · ':'')+'대기 '+q.waiting+'건'+(q.position?' · '+q.position+'번째':''):''
  el.replaceChildren();put(el,'i','','signal '+tone);put(el,'small',queueText||crewClock.label(a)||stateName)
  if(queueText)el.title=queueText
 }
}


// The Windows host reports subscription readiness per office, independently of remote presence.
const crewClock=(()=>{
 const host=window.chrome?.webview, readiness=new Map(),transfers=new Map(),queued=new Set()
 let busy=false,error='',officeCode=''
 host?.addEventListener('message',e=>{
  const [room,k,status]=String(e.data).split('|')
  if(['codex','agy'].includes(k)&&status&&!status.includes(':'))readiness.set(room+k,status)
 })
 const local=a=>['codex','agy'].includes(a.provider)
 const eligible=a=>a.kind==='guest'&&(local(a)||(!a.chatVersion&&['dot','browser'].includes(a.provider)))
 const pending=a=>transfers.get(a.id)>Date.now()
 const ready=a=>['로그인 확인됨','이 기기에서 실행 중'].includes(readiness.get(state.officeCode+a.provider))
 function label(a){
  if(connected(a)||state.off)return ''
  if(queued.has(a.id))return '업무함 대기'
  if(pending(a))return '연결 중'
  if(transfers.has(a.id))return '재시도 필요'
  return ''
 }
 function paint(){
  const button=$('crewClock')
  if(!button||!state)return
  if(officeCode!==state.officeCode){officeCode=state.officeCode;transfers.clear();queued.clear();error=''}
  if(!busy&&state.attendanceIds){queued.clear();for(const id of state.attendanceIds)queued.add(id)}
  const offline=team.filter(a=>eligible(a)&&!connected(a))
  for(const a of team)if(connected(a)||state.off){transfers.delete(a.id);queued.delete(a.id)}
  const pcs=offline.filter(local),waiting=offline.filter(a=>queued.has(a.id)).length
  const moving=pcs.filter(pending).length
  const failed=pcs.filter(a=>transfers.has(a.id)&&!pending(a)).length
  const native=isDesktopPC
  const info=[]
  if(state.queue?.length)info.push('AI 실행 '+state.queue.filter(q=>q.running).length+'명 · 대기 '+state.queue.reduce((n,q)=>n+q.waiting,0)+'건 · 제공사별 최대 2명 동시 실행')
  if(pcs.length)info.push(native?'구독 직원 '+pcs.length+'명을 이 PC에서 연결해요.':'구독 직원은 셋톡 Windows 앱에서 연결하세요.')
  if(moving)info.push(moving+'명 연결 중')
  if(failed)info.push(failed+'명 응답 없음 · AI 부르기에서 로그인 확인 후 다시 시도하세요.')
  if(offline.length>pcs.length)info.push((waiting?'업무함 대기 '+waiting+'명. ':'외부 직원에게 출근 요청을 남겨요. ')+'외부 앱에서 업무함을 열면 접속돼요.')
  if(error)info.push(error)
  $('crewClockNote').textContent=info.join(' ')
  $('crewSummary').textContent=$('lookup').hidden?'등록 '+team.length+'명 · 접속 '+team.filter(connected).length+'명 · 초대 대기 '+state.pending.length+'명':'조회 실패 · 마지막으로 확인한 명단'
  button.disabled=busy||!$('lookup').hidden||(!state.off&&!offline.some(a=>local(a)?native&&!pending(a):!queued.has(a.id)))
  button.textContent=busy?'출근 요청 중…':!offline.length&&!state.off?'출근 완료':moving?'연결 확인 중':failed?'다시 출근':'일괄 출근'
  button.onclick=start
 }
 async function start(){
  if(busy)return
  busy=true;error='';paint()
  const expectedOffice=state.officeCode
  try{
   await refresh()
   if(!$('lookup').hidden||expectedOffice!==state.officeCode)throw Error('사무실을 다시 확인하세요.')
   if(state.off){
    await api('company',{op:'shift',off:false,expectedOffice});await refresh()
    await new Promise(resolve=>setTimeout(resolve,2000));await refresh()
    if(state.off)throw Error('회사 출근 상태를 확인하세요.')
   }
   const targets=team.filter(a=>eligible(a)&&!connected(a))
   const ids=targets.filter(a=>!local(a)&&!queued.has(a.id)).map(a=>a.id)
   if(ids.length)try{
    const result=await api('clock-external',{ids,expectedOffice})
    for(const id of result.ids)queued.add(id)
   }catch(e){error=e.message}
   if(isDesktopPC)for(const provider of new Set(targets.filter(local).map(a=>a.provider))){
    try{
     await pcCall('check',{provider})
     for(const a of targets.filter(a=>a.provider===provider&&!pending(a))){
      if(state.officeCode!==expectedOffice)throw Error('사무실이 바뀌었어요.')
      if(!(await pcCall('resume',{provider,id:a.id})).ok){
       const pair=await api('pair-pc',{id:a.id,expectedOffice})
       await pcCall('bind',{...pair,provider,fresh:!a.config||a.chatVersion!==1})
      }
      transfers.set(a.id,Date.now()+90000)
     }
    }catch(e){error+=' '+provider+' · '+e.message}
   }
   await refresh()
  }catch(e){error=e.message}finally{busy=false;updateCrewState()}
 }
 setInterval(()=>{if($('crewClock')&&modal.open)updateCrewState()},1500)
 return {paint,label}
})()

function employeeMenu(anchor,a){
 if(!admin()||a.kind!=='guest')return openChat(a.id)
 const menu=put(document.body,'div','','employeeMenu')
 menu.setAttribute('role','group');menu.setAttribute('aria-label',a.name+' 선택')
 put(menu,'strong',a.name)
 put(menu,'small','업무함 · '+(connected(a)?'연결됨':'연결 대기')+(state.off?' · 새 업무 접수 중지됨':''))
 put(menu,'small','최근 답장 · '+(a.lastReplyAt?chatDate(a.lastReplyAt):'기록 없음'))
 if(isDesktopPC&&['codex','agy'].includes(a.provider)){
  put(menu,'small','실행 준비는 연결 상태에서 별도로 확인할 수 있어요.')
  put(menu,'button','AI 연결 상태').onclick=()=>{close();showSubscriptions()}
 }
 const events=new AbortController()
 const close=()=>{events.abort();menu.remove()}
 for(const [label,action] of [['직원 관리',staffHub],['1:1 대화',openChat]]){
  put(menu,'button',label).onclick=()=>{close();if(team.some(x=>x.id===a.id))action(a.id)}
 }
 if(isDesktopPC){
  const assigned=t=>t.space===Number(devMode)&&t.call?.id===a.id
  const job=conversations.deskJobs().find(j=>!j.closed&&j.tasks?.some(assigned))
  const task=job?.tasks.find(assigned)
  const start=task?.call?.started||task?.call?.at
  put(menu,'small',job?[job.goal,task.call.stage||job.status,start?Math.floor((Date.now()-start)/1000)+'초 경과':''].filter(Boolean).join(' · '):'진행 중인 비서실 업무 없음')
  put(menu,'button','진행 화면 보기').onclick=()=>{close();liveWork(job?.id)}
 }
 const rect=anchor.getBoundingClientRect()
 menu.style.left=Math.max(6,Math.min(innerWidth-menu.offsetWidth-6,rect.left+(rect.width-menu.offsetWidth)/2))+'px'
 menu.style.top=(rect.top>menu.offsetHeight+10?rect.top-menu.offsetHeight-8:rect.bottom+8)+'px'
 const on=(type,fn)=>window.addEventListener(type,fn,{signal:events.signal,capture:true})
 on('pointerdown',e=>{if(!menu.contains(e.target))close()})
 on('keydown',e=>{if(e.key==='Escape'){close();anchor.focus()}})
 on('resize',close);on('wheel',close)
 menu.querySelector('button').focus({preventScroll:true})
}
