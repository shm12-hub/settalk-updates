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
async function liveWork(selected=''){
 show('업무 진행','<div id="liveTools"></div><div id="liveWork"><section></section><section></section><section></section></div>')
 const root=$('liveWork'),tools=$('liveTools'),[list,events,result]=root.children
 const controller=new AbortController()
 const cleanup=()=>{controller.abort();observer.disconnect();modal.removeEventListener('close',cleanup)}
 const observer=new MutationObserver(()=>{if(!root.isConnected)cleanup()})
 observer.observe(modal,{childList:true});modal.addEventListener('close',cleanup)
 const add=(label,fn)=>activityButton(tools,label,fn)
 add('업무 보드',()=>openBoard())
 add('새 업무',()=>newWorkEntry())
 const other=put(tools,'details')
 put(other,'summary','다른 도구')
 const tool=(label,fn)=>activityButton(other,label,fn)
 tool('자동화',showWorkAutomation)
 tool('회의실',()=>conversations.listRooms('회의실'))
 tool(devMode?'개발 프로젝트':'수익 프로젝트',()=>openHuddle())
 if(devMode){tool('프로젝트 코드',()=>openProjectDesk());if(!officeId)tool('유지보수',openMaintenance)}
 const signal=put(tools,'small','연결 중…')
 signal.setAttribute('role','status')
 let jobs=[]
 function paint(){
  const left=list.scrollTop,top=events.scrollTop,right=result.scrollTop
  const j=jobs.find(x=>x.id===selected)||jobs[0]
  list.replaceChildren()
  const saved=state.cards.filter(c=>c.stage==='todo'&&!jobs.some(x=>x.card===c.id))
  if(saved.length){
   put(list,'h3','할 일 '+saved.length)
   for(const c of saved)activityButton(list,c.text,()=>detail(c.id,()=>liveWork(selected)))
  }
  if(jobs.length)put(list,'h3','AI 업무 '+jobs.length)
  for(const x of jobs){
   const b=activityButton(list,x.title,()=>{selected=x.id;events.scrollTop=result.scrollTop=0;paint()})
   b.setAttribute('aria-pressed',String(x===j))
   put(b,'small',x.status)
  }
  list.scrollTop=left
  if(!j){events.textContent=saved.length?'할 일을 선택하면 내용을 확인하고 AI에 맡길 수 있어요.':'새 업무를 눌러 첫 할 일을 적어 보세요.';result.replaceChildren();return}
  selected=j.id
  events.replaceChildren();result.replaceChildren()
  put(events,'h3','진행 기록');put(events,'b',j.title)
  put(result,'h3','결과와 검토')
  const history=j.tasks.flatMap(t=>t.events).sort((a,b)=>a.at-b.at)
  for(const e of history){
   const line=put(events,'article','')
   put(line,'small',new Date(e.at).toLocaleString('ko-KR')+' · '+e.name)
   put(line,'strong',e.stage)
   if(e.text)put(line,'p',e.text)
  }
  for(const t of j.tasks){
   if(t.stage)put(events,'p',t.worker+' · '+t.stage+' 진행 중','liveNow')
   if(t.reason)put(events,'p',t.reason,'deskWarn')
   if(t.result){
    put(result,'b',t.title);put(result,'pre',t.result)
    activityButton(result,'복사',async e=>{try{await navigator.clipboard.writeText(t.result);e.target.textContent='복사됨'}catch{err(Error('결과를 선택해서 복사하세요.'))}})
   }
   if(t.review)put(result,'p',t.review)
  }
  if(!history.length)put(events,'p',j.status)
  if(j.card)activityButton(result,'카드 · 승인 및 수정 요청',async()=>{
   await refresh()
   if(root.isConnected)detail(j.card,()=>liveWork(j.id))
  },'primary')
  else activityButton(result,'비서실에서 검토',()=>{secretaryUI.select(j.id);modal.close();conversations.enter('secretary')})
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
