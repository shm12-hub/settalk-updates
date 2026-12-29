const localSeat={id:'instant-device',level:1,pic:0,name:'기획',role:'기기 AI',kind:'device'}
let localWorker,localReady=false,loading='',engineChoice='team',processing=false
const instantSeats=()=>localReady?[localSeat]:[]
const chatActive=c=>c?.status==='working'&&state.now-c.at<180000
function engineText(){
 if(loading)return loading
 if(engineChoice==='device'&&localReady)return '기기 AI'
 if(engineChoice.startsWith('api-')&&credentials.has(+engineChoice.slice(4)))return directApps[+engineChoice.slice(4)][3]+' · API'
 return team.some(a=>connected(a)&&a.chatVersion)?'구독 직원':team.some(a=>connected(a)&&!a.config)?'업무함 연결':'AI 연결'
}
function updateEngine(){
 if(!state)return
 $('engine').textContent=engineText()
 $('engine').classList.toggle('on',engineChoice!=='team')
 $('engine').disabled=processing
}
function engineMenu(){
 show('채팅에 답할 AI','<p>@기획 · @검토로 호출하세요.</p><div id="choices"></div><p>검토 1회는 다른 구독 직원이 맡아요. 기기 AI와 API는 같은 모델을 한 번 더 호출해요.</p><button class="full" id="manageAI">AI 연결 · 관리</button>')
 const box=$('choices')
 function option(title,hint,handler){
  const b=put(box,'button','','option')
  const t=put(b,'span',title);put(t,'small',hint);b.onclick=handler
 }
 const select=id=>{engineChoice=id;modal.close();updateEngine();msg.focus()}
 option('ChatGPT + Gemini 구독',Object.keys(subscriptions).map(k=>subscriptions[k].name+(subMembers(k).some(connected)?' 연결됨':' 미접속')).join(' · '),showSubscriptions)
 option(localReady?'기기 AI 사용':loading||'기기 AI 켜기 · API 키 없음','Qwen2.5 0.5B · 최초 520MB 다운로드',()=>{if(localReady)return select('device');if(!loading){modal.close();loadDevice()}})
 option('연결된 팀원에게 보내기','이 PC의 AI 또는 브라우저 업무함',()=>select('team'))
 for(const [i,c] of credentials)option(directApps[i][3]+' API',c.model+' · 메시지마다 비용 확인',()=>select('api-'+i))

 if(localReady||loading)option('기기 AI 끄기','이 탭에서 메모리 해제',()=>{stopDevice();select('team')})
 $('manageAI').onclick=add
}
function stopDevice(){
 localWorker?.terminate();localWorker=null;localReady=false;loading=''
 if(engineChoice==='device')engineChoice='team'
 if(state)render()
 updateEngine()
}
function loadDevice(){
 loading='기기 AI 준비 중';updateEngine()
 let worker
 const failed=()=>{stopDevice();show('기기 AI 연결 실패','<p>다운로드 또는 메모리 상태를 확인하세요. API로 자동 전환하지 않았습니다.</p>')}
 try{worker=localWorker=new Worker('/device/run.js',{type:'module'})}catch{return failed()}
 worker.onerror=failed
 worker.onmessage=({data})=>{
  if(data.error)return failed()
  if(data.progress!==undefined)loading='AI 준비 '+data.progress+'%'
  if(data.ready){loading='';localReady=true;engineChoice='device';render()}
  updateEngine()
 }
 worker.postMessage({load:true})
}
function onDevice(q){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>end(),160000)
  function end(value){
   clearTimeout(timer)
   $('streamText').textContent=''
   if(value)resolve(value)
   else{stopDevice();reject(Error('기기 AI가 응답하지 않았어요.'))}
  }
  localWorker.onerror=()=>end()
  localWorker.onmessage=({data})=>{
   if(data.chunk!==undefined){$('streamText').textContent+=data.chunk;return}
   end(data.answer)
  }
  localWorker.postMessage(q)
 })
}
function promptTag(tag){
 if(dm)openChat()
 msg.value=msg.value.replace(/^@\S+\s*/,'')
 msg.value='@'+tag+' '+msg.value;msg.focus()
}
async function executeMention(id,engine,i,stage){
 const ref={id,engine,stage}
 if(engine==='api'){
  const res=await fetch('/api/model-chat',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-SetTalk-Action':'explicit'},body:JSON.stringify({...ref,...credentials.get(i),provider:directApps[i][0],confirm:'one-request'})})
  const data=await res.json()
  if(!res.ok)throw Error(data.error||'API 응답을 받을 수 없어요.')
  return data
 }
 const q=await api('chat-start',ref)
 try{
  const answer=onDevice(q);await refresh()
  return await api('chat-end',{...ref,text:await answer})
 }catch(e){await api('chat-end',{...ref,failed:true}).catch(()=>{});throw e}
}
let intakeAttempt
function intakeMode(){
 const b=$('intakeMode')
 if(!b)return
 b.hidden=!!dm||!team.some(a=>a.kind==='guest'&&isPCStaff(a.provider)&&a.chatVersion===1)
 const auto=b.dataset.mode!=='chat'
 b.textContent=auto?'AI 업무 지시':'일반 메시지'
 b.title=auto?'일반 메시지로 전환':'자동 접수 켜기'
 b.setAttribute('aria-label',b.textContent+' · '+b.title)
 const send=$('send'),on=!b.hidden&&auto
 send.classList.toggle('aiSend',on)
 send.title=on?'AI 업무로 전송':'전송'
 send.setAttribute('aria-label',send.title)
 b.setAttribute('aria-pressed',String(auto))
 if(!b.hidden)msg.placeholder=auto?'AI에게 업무 지시…':'팀에 메시지 보내기…'
}
async function sendChat(e){
 e.preventDefault()
 if($('toolsFold'))$('toolsFold').open=false
 const raw=msg.value.trim(),to=dm
 let text
 try{text=typeof chatDocs==='undefined'?raw:chatDocs.read(msg)}catch(error){return err(error)}
 const attachment=chatDocs.attachment(msg)
 const clearSent=()=>chatDocs.sent(msg,to,raw,attachment)
 if(!text||$('send').disabled)return
 const attendance=/^(?:@(?:전체|all)\s+)?(?:테스트\s*\d*\s*)?\/?출석\s*(?:체크|확인)?(?:\s*해\s*줘)?(?:\s*\d+)?[.!?]*$/i.test(raw)
 if(!to&&canManage&&!attachment&&(attendance||/^@(?:전체|all)(?=[\s,!?，。]|$)/i.test(raw))){
  const people=team.filter(a=>connected(a)&&a.worker&&(!isPCStaff(a.provider)||a.config&&a.chatVersion===1))
  if(state.off||!people.length){err(Error(state.off?'먼저 출근하세요.':'답장할 수 있는 직원이 없어요. AI 연결에서 로그인과 모델을 확인하세요.'));return}
  if(!await inlineCheck(people.length+'명에게 각각 답장을 요청할까요? 직원별로 AI 구독 사용량이 차감될 수 있어요.\n'+people.map(a=>a.name).join(', ')))return
  $('send').disabled=true
  try{
   await api('send',{text,broadcast:people.map(a=>a.id),attendance,expectedOffice:state.officeCode})
   clearSent();last='';await refresh()
  }catch(error){err(error)}finally{$('send').disabled=false}
  return
 }
 if(!to&&raw===text&&briefCommand(text)){msg.value='';return}
 const mode=$('intakeMode')
 const capture=!to&&canManage&&(/^(?:@비서|\/지시)\s+/.test(text)||mode&&!mode.hidden&&mode.dataset.mode!=='chat'&&!/^[@/]/.test(text))
 if(capture){
  const key=JSON.stringify([state.officeCode,text])
  if(intakeAttempt?.key!==key)intakeAttempt={key,id:crypto.randomUUID()}
  $('send').disabled=true
  try{
   await api('send',{text,orderId:intakeAttempt.id,expectedOffice:state.officeCode})
   clearSent()
   intakeAttempt=null;last='';await refresh()
  }catch(error){err(error)}finally{$('send').disabled=false}
  return
 }
 const role=!to&&text.match(/^@(기획|검토|개발|비서)(?=[\s,!?，。]|$)/)?.[1]
 const review=!!(!to&&text.startsWith('@')&&$('reviewOnce').checked)
 const i=+engineChoice.slice(4)
 const engine=role&&(engineChoice==='device'&&localReady?'device':engineChoice.startsWith('api-')&&credentials.has(i)?'api':null)
 const label=engine==='api'?directApps[i][3]+' API':engine==='device'?'기기 AI':''
 if(loading&&role){err(Error('기기 AI를 준비하고 있어요. 준비가 끝나면 보내 주세요.'));return}
 if(review&&engine&&role!=='기획'){err(Error('기기 AI와 API의 검토는 @기획에서 사용하세요.'));return}
 if(engine&&processing){err(Error('이전 답변을 마친 뒤 보내 주세요.'));return}
 if(engine==='api'&&!await inlineCheck(label+' · '+credentials.get(i).model+'로 '+(review?'초안과 검토를 최대 2회':'1회')+' 요청해요. 구독과 별도로 과금될 수 있습니다. 실행할까요?'))return
 $('send').disabled=true
 let sent
 try{
  sent=await api('send',{text,to,review,engine,label})
  clearSent()
  if(review)$('reviewOnce').checked=false
  if(engine){processing=true;updateEngine()}
  last='';await refresh()
 }catch(error){err(error);return}finally{$('send').disabled=false}
 if(!engine)return
 try{
  const result=await executeMention(sent.id,engine,i,'draft')
  if(result.review){await refresh();await executeMention(sent.id,engine,i,'review')}
 }catch(error){err(error)}
 finally{processing=false;updateEngine();await refresh()}
}
function chatPhase(m){
 if(m.broadcast){
  const done=m.broadcast.filter(c=>c.status==='done').length
  const lines=m.broadcast.filter(c=>c.status!=='done').map(c=>{
   const a=team.find(a=>a.id===c.target)
   const phase=c.status==='failed'?(pcLabels[c.failure]||'실행 실패'):!a||!connected(a)?'연결 끊김':chatActive(c)?'답변 중':state.now-c.at>=(c.status==='working'?180000:86400000)?'응답 확인 만료':state.waiting.some(([id,t,got])=>id===m.id&&t===c.target&&got)?'업무함 수신':'전달 대기'
   return esc(c.label)+' · '+phase
  })
  return ['답장 '+done+'/'+m.broadcast.length+'명',...lines].join('<br>')
 }
 const c=m.chat
 if(!c)return ''
 const name=esc(c.label)
 if(c.status==='done')return c.reviewRequested&&!c.reviewer?'초안 완료 · 연결된 검토 담당 없음':''
 if(c.status==='scheduled')return '예약 확인형 · 채팅은 자동 실행되지 않아요'
 if(c.status==='failed')return (pcLabels[c.failure]||'실행 실패')+' · 자동 재시도 안 함'
 const person=team.find(a=>a.id===c.target)
 if(c.status==='offline'||(c.engine==='guest'&&(!person||!connected(person))))return '연결 끊김 · <button type="button" data-retry="'+esc(m.id)+'">다시 요청하기</button>'
 if(c.status==='working'&&!chatActive(c)||c.status==='waiting'&&state.now-c.at>=(c.engine==='guest'?86400000:180000))return '응답 확인 만료'
 const phase=c.stage==='review'?'검토 · ':''
 return phase+name+' · '+(chatActive(c)?'답변 중':state.waiting.some(([id,a,got])=>id===m.id&&a===c.target&&got)?'업무함 수신':'전달 대기')
}
function threads(list){
 const ids=new Set(list.map(m=>m.id)),groups=new Map()
 for(const m of list)if(m.replyTo&&ids.has(m.replyTo)){
  if(!groups.has(m.replyTo))groups.set(m.replyTo,[])
  groups.get(m.replyTo).push(m)
 }
 return list.filter(m=>!m.replyTo||!ids.has(m.replyTo)).map(m=>({m,replies:groups.get(m.id)||[]})).sort((a,b)=>(a.replies.at(-1)||a.m).time-(b.replies.at(-1)||b.m).time)
}
function drawChat(list){
 let day=''
 function entry(m){
  const date=new Date(m.time)
  const receipt=m.orderId?'<button class="orderReceipt" data-order="'+esc(m.orderId)+'">비서실 접수 · 보기</button>':''
  return '<article class="'+(m.from===state.me?'mine':'')+'">'+(m.from===state.me?'':face(m))+'<div><b>'+esc(m.from===state.me?'나':m.name)+'</b><time>'+chatDate(m.time)+'</time>'+(m.replyTo?'<small> ↳ '+(m.phase==='review'?'검토':m.phase==='draft'?'초안':'답변')+'</small>':'')+'<div class="chatContent" data-chat-id="'+esc(m.id)+'"></div>'+receipt+'</div></article>'
 }
 return threads(list).map(({m,replies})=>{
  const date=new Date(m.time).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'})
  const sep=day===date?'':'<div class="date">'+date+'</div>';day=date
  const phase=chatPhase(m)
  return sep+'<div class="thread" data-root="'+esc(m.id)+'">'+entry(m)+(replies.length?'<div class="replies">'+replies.map(entry).join('')+'</div>':'')+(phase?'<div class="phase">'+phase+'</div>':'')+'</div>'
 }).join('')
}
let inboxView='approval'
function reports(){
 show('받은함','<div id="reports"></div>')
 fillReports()
}
function approvalOrders(){
 return conversations.deskJobs().filter(j=>!j.card&&j.spaces?.includes(Number(devMode))&&j.status==='결과 확인')
}
function approvalCount(){
 return state.cards.filter(c=>c.stage==='approve').length+approvalOrders().length+Number(state.development?.status==='검토 대기')
}
function fillReports(){
 const box=$('reports')
 if(!box||!modal.open)return
 const orders=approvalOrders()
 const key=inboxView+':'+state.rev+':'+state.officeCode+':'+orders.map(j=>j.id+j.rev).join(',')
 if(box.dataset.key===key)return
 box.dataset.key=key;box.replaceChildren()
 const routes=new Map([...(state.deliveries||[])].reverse().map(r=>[r.key,r]))
 function receipt(el,key){
  const r=routes.get(key)
  if(r)put(el,'small',r.desk+' 자동 접수 → 사장실 전달 · '+new Date(r.at).toLocaleString('ko-KR'))
 }
 const cards=state.cards.filter(c=>c.stage==='approve')
 const needs=approvalCount()
 const tabs=put(box,'div','','inboxTabs')
 for(const [key,label] of [...(admin()?[['approval','결재할 일 '+needs]]:[]),['results','받은 결과']]){
  const tab=put(tabs,'button',label)
  tab.dataset.view=key
  tab.setAttribute('aria-pressed',String(key===inboxView||!admin()))
  tab.onclick=()=>{inboxView=key;fillReports();box.querySelector('[aria-pressed=true]')?.focus()}
 }
 if(admin()&&inboxView==='approval'){
  if(!needs)put(box,'p','결재할 일이 없어요.')
  for(const c of cards){
   const b=put(box,'button',c.project+' · '+c.text.slice(0,54),'option')
   receipt(b,'card:'+c.id)
   b.onclick=()=>detail(c.id,reports)
  }
  if(state.development?.status==='검토 대기'){
   const b=put(box,'button','개발 검토 · '+state.development.goal.slice(0,55),'option')
   receipt(b,'dev:'+state.development.id)
   b.onclick=()=>{modal.close();window.openHuddle()}
  }
  for(const j of orders){
   const b=put(box,'button',j.goal.slice(0,55),'option')
   put(b,'small','비서실 → 사장실 · 결과 확인')
   b.onclick=()=>{modal.close();secretaryUI.select(j.id);conversations.enter('secretary')}
  }
  return
 }
 if(admin()){
  for(const c of state.cards.filter(c=>c.stage==='done').sort((a,b)=>b.at-a.at)){
   const b=put(box,'button',c.project+' · '+c.text.slice(0,54),'option')
   put(b,'small',c.run?.closed==='취소'?'취소됨 · 남은 기록':'승인 완료');b.onclick=()=>detail(c.id,reports)
  }
  if(state.job?.result){
   const b=put(box,'button',state.job.goal.slice(0,55),'option')
   put(b,'small',state.job.result.slice(0,150))
   receipt(b,'job:'+state.job.id)
   b.onclick=()=>showResult(state.job)
  }
  if(state.job)put(box,'button','업무 결과와 기록','option').onclick=historyMenu
 }
 const rows=threads(state.log.filter(m=>!m.to)).filter(a=>a.replies.length&&!a.m.broadcast?.some(x=>x.attendance)).reverse()
 for(const x of rows){
  const response=x.replies.at(-1)
  const b=put(box,'button','','option')
  const t=put(b,'span',response.name+' · '+chatDocs.preview(x.m.text).slice(0,55))
  put(t,'small',chatDocs.preview(response.text))
  receipt(t,'chat:'+response.id)
  b.onclick=()=>{openChat();logEl.querySelector('[data-root="'+x.m.id+'"]')?.scrollIntoView({block:'center'})}
 }
 if(!rows.length)put(box,'p','팀 채팅 답변이 아직 없어요.')
 if(admin()&&isDesktopPC)put(box,'button','보고 분석 · 후속 업무','option').onclick=()=>secretaryUI.brief()

}
function initChat(){
 chatDocs.bind(msg,$('mention').parentElement,2000)
 if(canManage){
  if(isDesktopPC)initRollCall()
  const b=document.createElement('button')
  b.type='button';b.id='intakeMode';b.hidden=true
  msg.before(b)
  const key='settalk.intake.'+Number(devMode)
  try{b.dataset.mode=localStorage.getItem(key)||'auto'}catch{}
  b.onclick=()=>{
   b.dataset.mode=b.dataset.mode==='chat'?'auto':'chat'
   try{localStorage.setItem(key,b.dataset.mode)}catch{}
   intakeMode();$('toolsFold').open=false;msg.focus()
  }
 }
 logEl.addEventListener('click',e=>{
  if(e.target.dataset.order&&canManage){
   const id=e.target.dataset.order
   localAction('secretary',{op:'view'}).then(data=>{
    if(!data.jobs.some(j=>j.id===id))throw Error('최근 업무 목록에 없는 기록이에요.')
    secretaryUI.select(id);conversations.updateDesk(data);conversations.enter('secretary')
   }).catch(err)
   return
  }
  const root=state?.log.find(m=>m.id===e.target.dataset.retry)
  if(!root)return
  msg.value=root.text;$('reviewOnce').checked=root.chat.reviewRequested
  engineMenu()
 })
 $('chatTab').onclick=()=>{
  if(innerWidth>820&&!document.body.classList.contains('wide')&&!$('taskWorkspace')){
   $('home').click();return
  }
  if(dm||!$('workPanel').hidden)openChat()
  document.body.classList.remove('wide')
  document.body.classList.add('chatting')
  conversations.enter('inbox')
  render()
 }
 $('reportTab').onclick=reports
 $('engine').onclick=engineMenu
 $('compose').onsubmit=sendChat
 if(matchMedia('(max-width:820px)').matches){document.body.classList.add('chatting');$('chatTab').classList.add('active');$('home').classList.remove('active')}
}
