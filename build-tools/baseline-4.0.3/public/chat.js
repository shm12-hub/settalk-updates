const localSeat={id:'instant-device',level:1,pic:0,name:'기획',role:'기기 AI',kind:'device'}
let localWorker,localReady=false,loading='',engineChoice='team',processing=false
const instantSeats=()=>localReady?[localSeat]:[]
const chatActive=c=>c?.status==='working'&&state.now-c.at<180000
function engineText(){
 if(loading)return loading
 if(engineChoice==='device'&&localReady)return '기기 AI'
 if(engineChoice.startsWith('api-')&&credentials.has(+engineChoice.slice(4)))return directApps[+engineChoice.slice(4)][3]+' · API'
 return team.some(a=>connected(a)&&a.chatVersion)?'구독 연결':team.some(a=>connected(a)&&!a.config)?'업무함 연결':'AI 연결'
}
function updateEngine(){
 if(!state)return
 $('engine').textContent=engineText()
 $('engine').classList.toggle('on',engineChoice!=='team')
 $('engine').disabled=processing
}
function engineMenu(){
 show('채팅에 답할 AI','<p>@ChatGPT 또는 @Gemini로 요청하세요. 검토 1회를 켜면 연결된 다른 구독이 한 번 검토합니다. @기획과 @검토로도 부를 수 있어요.</p><div id="choices"></div><p>기기 AI는 이 탭에서 실행하는 소형 모델입니다. 처음 켜면 약 520MB를 다운로드합니다. 기기에 따라 느리거나 실행이 어려울 수 있고 한국어 답변이 부정확할 수 있어요. 검토 1회를 켜면 기기 AI와 API는 같은 모델이 검토자 역할로 한 번 더 읽어요.</p><button class="full" id="manageAI">연결 관리</button>')
 const box=$('choices')
 function option(title,hint,handler){
  const b=put(box,'button','','option')
  const t=put(b,'span',title);put(t,'small',hint);b.onclick=handler
 }
 const select=id=>{engineChoice=id;modal.close();updateEngine();msg.focus()}
 option('ChatGPT + Gemini 구독',Object.keys(subscriptions).map(k=>subscriptions[k].name+(subMembers(k).some(connected)?' 연결됨':' 미접속')).join(' · '),showSubscriptions)
 option(localReady?'기기 AI 사용':loading||'기기 AI 켜기 · API 키 없음','Qwen2.5 0.5B · 이 기기에서 실행',()=>{if(localReady)return select('device');if(!loading){modal.close();loadDevice()}})
 option('연결된 팀원에게 보내기','이 PC의 AI 또는 브라우저 업무함',()=>select('team'))
 for(const [i,c] of credentials)option(directApps[i][3]+' API',c.model+' · 메시지마다 비용 확인',()=>select('api-'+i))
 option('API 연결','직접 선택할 때만 사용',selectDirect)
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
async function sendChat(e){
 e.preventDefault()
 const text=msg.value.trim(),to=dm
 if(!text||$('send').disabled)return
 if(!to&&briefCommand(text)){msg.value='';return}
 const role=!to&&text.match(/^@(기획|검토|개발|비서)(?=[\s,!?，。]|$)/)?.[1]
 const review=!!(!to&&text.startsWith('@')&&$('reviewOnce').checked)
 const i=+engineChoice.slice(4)
 const engine=role&&(engineChoice==='device'&&localReady?'device':engineChoice.startsWith('api-')&&credentials.has(i)?'api':null)
 const label=engine==='api'?directApps[i][3]+' API':engine==='device'?'기기 AI':''
 if(loading&&role){err(Error('기기 AI를 준비하고 있어요. 준비가 끝나면 보내 주세요.'));return}
 if(review&&engine&&role!=='기획'){err(Error('기기 AI와 API의 검토는 @기획에서 사용하세요.'));return}
 if(engine&&processing){err(Error('이전 답변을 마친 뒤 보내 주세요.'));return}
 if(engine==='api'&&!confirm(label+' · '+credentials.get(i).model+'로 '+(review?'초안과 검토를 최대 2회':'1회')+' 요청해요. 구독과 별도로 과금될 수 있습니다. 실행할까요?'))return
 $('send').disabled=true
 let sent
 try{
  sent=await api('send',{text,to,review,engine,label})
  if(msg.value.trim()===text)msg.value=''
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
 const c=m.chat
 if(!c)return ''
 const name=esc(c.label)
 if(c.status==='done')return c.reviewRequested&&!c.reviewer?'초안 완료 · 연결된 검토 담당 없음':''
 if(c.status==='scheduled')return '예약 확인형 · 채팅은 자동 실행되지 않아요'
 if(c.status==='failed')return '실행 실패 · 자동 재시도 안 함'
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
  return '<article class="'+(m.from===state.me?'mine':'')+'">'+(m.from===state.me?'':face(m))+'<div><b>'+esc(m.from===state.me?'나':m.name)+'</b><time>'+date.toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit'})+'</time>'+(m.replyTo?'<small> ↳ '+(m.phase==='review'?'검토':m.phase==='draft'?'초안':'답변')+'</small>':'')+'<p>'+esc(m.text)+'</p></div></article>'
 }
 return threads(list).map(({m,replies})=>{
  const date=new Date(m.time).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'short'})
  const sep=day===date?'':'<div class="date">'+date+'</div>';day=date
  const phase=chatPhase(m)
  return sep+'<div class="thread" data-root="'+esc(m.id)+'">'+entry(m)+(replies.length?'<div class="replies">'+replies.map(entry).join('')+'</div>':'')+(phase?'<div class="phase">'+phase+'</div>':'')+'</div>'
 }).join('')
}
function reports(){
 show('보고함','<div id="reports"></div>')
 fillReports()
}
function fillReports(){
 const box=$('reports')
 if(!box||!modal.open)return
 const key=state.rev+':'+state.officeCode
 if(box.dataset.key===key)return
 box.dataset.key=key;box.replaceChildren()
 const rows=threads(state.log.filter(m=>!m.to)).filter(a=>a.replies.length).reverse()
 for(const x of rows){
  const response=x.replies.at(-1)
  const b=put(box,'button','','option')
  const t=put(b,'span',response.name+' · '+x.m.text.slice(0,55))
  put(t,'small',response.text.slice(0,130))
  b.onclick=()=>{openChat();logEl.querySelector('[data-root="'+x.m.id+'"]')?.scrollIntoView({block:'center'})}
 }
 if(!rows.length)put(box,'p','팀 채팅에 답변이 오면 여기에 모여요.')
 if(state.job)put(box,'button','업무 결과와 기록','full').onclick=historyMenu
 put(box,'button','업무 맡기기','primary full').onclick=()=>taskForm()
}
function initChat(){
 logEl.addEventListener('click',e=>{
  const root=state?.log.find(m=>m.id===e.target.dataset.retry)
  if(!root)return
  msg.value=root.text;$('reviewOnce').checked=root.chat.reviewRequested
  engineMenu()
 })
 $('chatTab').onclick=()=>openChat()
 $('reportTab').onclick=reports
 $('engine').onclick=engineMenu
 $('quickPlan').onclick=()=>promptTag('기획')
 $('compose').onsubmit=sendChat
 $('chatTask').onclick=()=>taskForm()
 if(matchMedia('(max-width:820px)').matches){document.body.classList.add('chatting');$('chatTab').classList.add('active');$('home').classList.remove('active')}
}
