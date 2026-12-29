// The stream carries office-scoped progress and final outputs, never model reasoning.
function activityButton(parent,text,fn,cls='option'){
 const b=put(parent,'button',text,cls)
 b.type='button';b.onclick=fn
 return b
}
async function rulesHub(){
 const data=await localAction('secretary',{op:'view'})
 show('규칙과 기억','<section id="rulesHub"></section>')
 const el=$('rulesHub')
 activityButton(el,'공통 규칙 · 사무실 및 팀',()=>secretaryUI.policy())
 activityButton(el,'직원별 규칙',()=>staffHub())
 activityButton(el,'업무 스킬',()=>secretaryUI.manage(data))
 const who=put(el,'select','')
 who.setAttribute('aria-label','기억을 확인할 직원')
 for(const a of team.filter(a=>a.kind==='guest'))who.add(new Option(a.name,a.id))
 activityButton(el,'학습된 기억',()=>{
  const a=team.find(a=>a.id===who.value)
  if(!a)return err(Error('직원을 먼저 선택하세요.'))
  show('학습된 기억','<div id="memberRecall"></div>')
  const box=$('memberRecall')
  activityButton(box,'← 규칙과 기억',rulesHub)
  secretaryUI.memories(box,a,()=>{})
 })
}
let leaveLive=window.leaveLive=()=>{}
async function liveWork(selected=''){
 if(modal.open)modal.close()
 leaveLive()
 const view=put(document.body,'div','','taskWorkspace')
 view.id='taskWorkspace';view.setAttribute('role','region');view.setAttribute('aria-label','업무 진행')
 view.innerHTML='<div id="liveTools"></div><div id="liveWork"><section></section><section></section><section></section></div>'
 const root=$('liveWork'),tools=$('liveTools'),[list,events,result]=root.children
 const controller=new AbortController()
 const header=document.querySelector('body>header'),main=document.querySelector('body>main')
 const prior=main.inert
 main.inert=true
 const resize=()=>{const r=header.getBoundingClientRect();view.style.top=Math.max(0,r.bottom)+'px'}
 const size=new ResizeObserver(resize)
 size.observe(header);resize()
 const cleanup=()=>{
  if(controller.signal.aborted)return
  controller.abort();size.disconnect();view.remove();main.inert=prior
  leaveLive=window.leaveLive=()=>{};window.syncNavigation?.()
 }
 leaveLive=window.leaveLive=cleanup
 const listen={capture:true,signal:controller.signal}
 header.addEventListener('click',e=>{if(e.target.closest('#home,#deskNav,#chatTab,#people,#toggleChat'))cleanup()},listen)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.open&&!$('inlineCheck'))cleanup()},listen)
 window.syncNavigation?.()
 const add=(label,fn)=>activityButton(tools,label,fn)
 add('사무실',()=>{cleanup();$('home').click()})
 let mode='live'
 const tabs=put(tools,'div','','workTabs')
 for(const [key,label] of [['live','진행 중'],['board','할 일'],['approve','결재 대기']]){
  const tab=activityButton(tabs,label,()=>{mode=key;filter.value='';paint()})
  tab.dataset.view=key
 }
 const filters=put(view,'div','','workFilters');root.before(filters)
 if(devMode)put(filters,'button','코드 작업실').onclick=()=>$('studioNav').click()
 const search=put(filters,'input');search.type='search';search.placeholder='업무·담당자 검색';search.setAttribute('aria-label',search.placeholder)
 const filter=put(filters,'select');filter.setAttribute('aria-label','업무 상태')
 for(const label of ['','진행 중','결재 대기','완료'])filter.add(new Option(label||'전체',label))
 search.oninput=filter.onchange=()=>paint()
 activityButton(filters,'전체 보드',()=>openBoard())
 const matches=(text,status)=>text.toLowerCase().includes(search.value.trim().toLowerCase())&&(!filter.value||filter.value===status)
 const statusOf=c=>c.stage==='done'?'완료':c.stage==='approve'?'결재 대기':c.stage==='todo'?'할 일':'진행 중'
 add('새 업무',()=>{cleanup();newWorkEntry()})
 const other=put(tools,'details')
 put(other,'summary','다른 도구')
 const tool=(label,fn)=>activityButton(other,label,fn)
 tool('자동화',showWorkAutomation)
 tool('회의실',()=>conversations.listRooms('회의실'))
 tool(devMode?'개발 프로젝트':'수익 프로젝트',()=>openHuddle())
 if(devMode){tool('프로젝트 코드',()=>openProjectDesk());if(!officeId)tool('유지보수',openMaintenance)}
 const signal=put(tools,'small','연결 중…')
 signal.setAttribute('role','status')
 let jobs=[],terminal=false
 function paint(){
  const left=list.scrollTop,top=events.scrollTop,right=result.scrollTop
  for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.view===mode))
  const phase=x=>x.closed||/완료/.test(x.status)?'완료':/결재|결과 확인|승인 대기/.test(x.status)?'결재 대기':'진행 중'
  const shown=jobs.filter(x=>(mode==='live'||mode==='approve'&&phase(x)==='결재 대기'&&!state.cards.some(c=>c.id===x.card&&c.stage==='approve'))&&matches([x.title,...x.tasks.map(t=>t.worker)].join(' '),phase(x)))
  const j=shown.find(x=>x.id===selected)||shown[0]
  list.replaceChildren()
  const saved=state.cards.filter(c=>(mode==='approve'?c.stage==='approve':mode==='board'||c.stage==='todo'&&!jobs.some(x=>x.card===c.id))&&matches([c.text,c.project,team.find(a=>a.id===c.assignee)?.name].join(' '),statusOf(c)))
  const empty=!shown.length&&!saved.length
  root.classList.toggle('emptyWork',empty)
  if(empty){
   events.replaceChildren();result.replaceChildren()
   const conditional=search.value||filter.value
   put(list,'p',conditional?'검색 조건에 맞는 업무가 없습니다.':mode==='live'?'진행 중인 업무가 없습니다.':mode==='approve'?'이 사무실에 결재할 업무가 없습니다.':'저장한 할 일이 없습니다.')
   if(conditional)activityButton(list,'검색 초기화',()=>{filter.value=search.value='';paint()})
   else if(mode==='approve')activityButton(list,'받은함 열기',()=>{cleanup();$('reportTab').click()})
   else activityButton(list,'새 업무 작성',()=>{cleanup();newWorkEntry()},'primary')
   return
  }
  if(mode!=='live'){
   for(const x of shown)activityButton(list,'결재 대기 · '+x.title,()=>{selected=x.id;paint()}).setAttribute('aria-pressed',String(x.id===selected))
   for(const c of saved)activityButton(list,statusOf(c)+' · '+c.text,()=>{selected=c.id;paint()}).setAttribute('aria-pressed',String(c.id===selected))
   if(j&&(selected===j.id||!saved.length)){
    events.replaceChildren();result.replaceChildren()
    put(events,'h3',j.title);put(events,'p',j.status)
    for(const t of j.tasks)if(t.result)chatDocs.rich(result,String(t.result))
    if(j.kind==='project')activityButton(result,'프로젝트에서 검토',()=>openProjectDesk('',j.slot),'primary')
    else activityButton(result,'비서실에서 검토',()=>{cleanup();secretaryUI.select(j.id);conversations.enter('secretary')},'primary')
    return
   }
   const c=saved.find(c=>c.id===selected)||saved[0]
   events.replaceChildren();result.replaceChildren()
   if(!c){events.textContent='해당하는 업무가 없습니다.';return}
   put(events,'h3',c.text);put(events,'p',[c.project,statusOf(c),team.find(a=>a.id===c.assignee)?.name||'미배정'].join(' · '))
   if(c.result)chatDocs.rich(result,String(c.result))
   activityButton(result,c.stage==='approve'?'결재 내용 검토':'카드 열기',()=>detail(c.id,()=>{modal.close();paint()}),'primary')
   return
  }
  if(saved.length){
   put(list,'h3','할 일 '+saved.length)
   for(const c of saved)activityButton(list,c.text,()=>detail(c.id,()=>liveWork(selected)))
  }
  if(shown.length)put(list,'h3','AI 업무 '+shown.length)
  for(const x of shown){
   const b=activityButton(list,x.title,()=>{selected=x.id;events.scrollTop=result.scrollTop=0;paint()})
   b.setAttribute('aria-pressed',String(x===j))
   put(b,'small',(x.shared?'두 사무실 · ':'')+x.status)
  }
  list.scrollTop=left
  if(!j){events.textContent=search.value||filter.value?'조건에 맞는 업무가 없습니다.':saved.length?'할 일을 선택하면 내용을 확인하고 AI에 맡길 수 있어요.':'새 업무를 눌러 첫 할 일을 적어 보세요.';result.replaceChildren();return}
  selected=j.id
  events.replaceChildren();result.replaceChildren()
  put(events,'h3','진행 기록');put(events,'b',j.title)
  put(result,'h3','결과와 검토')
  const history=j.tasks.flatMap(t=>t.events).sort((a,b)=>a.at-b.at)
  for(const e of history){
   const line=put(events,'article','')
   put(line,'small',(Number.isFinite(e.at)&&e.at>0&&e.at<=8640000000000000?new Date(e.at).toLocaleString('ko-KR')+' · ':'')+e.name)
   put(line,'strong',e.stage)
   if(e.text)put(line,'p',e.text)
  }
  for(const t of j.tasks){
   if(t.stage)put(events,'p',t.worker+' · '+t.stage+(/중$/.test(t.stage.trim())?'':' 진행 중'),'liveNow')
   if(t.reason)put(events,'p',t.reason,'deskWarn')
   if(t.result){
    put(result,'b',t.title);chatDocs.rich(put(result,'div','','taskText'),String(t.result))
    activityButton(result,'복사',async e=>{try{await navigator.clipboard.writeText(t.result);e.target.textContent='복사됨'}catch{err(Error('결과를 선택해서 복사하세요.'))}})
   }
   if(t.review)put(result,'p',t.review)
  }
  if(!history.length)put(events,'p',j.status)
  if(j.kind==='project'){
   activityButton(result,j.pending?.length?'명령 승인 요청 '+j.pending.length+'건':'코드 변경 검토',()=>openProjectDesk('',j.slot),'primary')
   activityButton(result,terminal?'카드 보기':'터미널 로그',()=>{terminal=!terminal;paint()})
   if(terminal){
    events.replaceChildren()
    put(events,'pre',(j.stream||[]).map(e=>new Date(e.at).toLocaleTimeString()+' ['+e.kind+'] '+e.text).join('\n')||'기록 대기')
   }
  }
  else if(j.kind==='team')activityButton(result,'팀 업무 보기',()=>{cleanup();$('home').click()})
  else if(j.kind==='call')put(result,'p','완료 후 해당 도구에서 결과를 확인하세요.')
  else if(j.card)activityButton(result,'카드 · 승인 및 수정 요청',async()=>{
   await refresh()
   if(root.isConnected)detail(j.card,()=>liveWork(j.id))
  },'primary')
  else activityButton(result,'비서실에서 검토',()=>{cleanup();secretaryUI.select(j.id);conversations.enter('secretary')})
  events.scrollTop=top;result.scrollTop=right
 }
 while(!controller.signal.aborted){
  try{
   const r=await fetch('/local/live',{method:'POST',signal:controller.signal,body:'{}'})
   if(!r.ok)throw Error()
   const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
   let buffer=''
   while(true){
    const {value,done}=await reader.read()
    if(done)break
    buffer+=value
    const frames=buffer.split('\n\n');buffer=frames.pop()
    for(const f of frames)if(f.startsWith('data: ')){
     jobs=JSON.parse(f.slice(6));signal.textContent=state.title+' · 실시간 연결';paint()
    }
   }
  }catch{if(controller.signal.aborted)return}
  signal.textContent='연결 끊김 · 마지막 기록 표시 중'
  await new Promise(r=>setTimeout(r,3000))
 }
}
