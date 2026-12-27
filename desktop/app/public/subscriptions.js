const subscriptions={
 codex:{name:'ChatGPT',tool:'Codex',logo:8,role:devMode?'개발 · 코드 작성':'기획',level:devMode?2:1,pic:0},
 agy:{name:'Gemini',tool:'Antigravity',logo:5,role:devMode?'기획 · 코드 검토':'검토',level:4,pic:4}
}
function subMembers(key){
 return team.filter(a=>a.kind==='guest'&&a.provider===key)
}
const pcSecret=isDesktopPC
async function pcCall(op,info={}){
 const r=await fetch('/local/pc/'+op,{signal:op==='status'?AbortSignal.timeout(14000):undefined,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...info,room:state.officeCode})})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'PC 연결을 확인하세요.')
 return result
}
function updateSubscriptions(){
 if(state&&sessionStorage.getItem('settalkOpen')==='yes'&&!modal.open){
  sessionStorage.removeItem('settalkOpen');queueMicrotask(()=>{if(!modal.open)showSubscriptions()})
 }
 if($('pcPanel')&&modal.open)paintService($('pcPanel'))
}
const pcLabels={ok:'로그인 확인',auth:'다시 로그인 필요',missing:'CLI 설치 필요',credits:'Google 개인 구독·크레딧 설정 확인',timeout:'확인 시간 초과',network:'네트워크 확인',quota:'사용 한도 확인',unknown:'로그인 확인 불가',model:'모델 설정 확인',empty:'빈 응답',output:'출력 한도 초과'}
function seatStatusPC(a,report){
 if(state.off)return '회사 퇴근 중'
 if(!Object.hasOwn(subscriptions,a.provider))return connected(a)?'외부 업무함 접속':'접속 대기'
 if(!report)return '확인 중…'
 const seat=report.seats.find(s=>s.id===a.id&&s.provider===a.provider)
 if(!seat)return connected(a)?'이 PC 연결 미확인':'직원 연결 필요'
 if(!seat.live||Date.now()-seat.last>=45000)return '연결 응답 대기'
 const auth=report.services[a.provider]
 if(auth!=='ok')return pcLabels[auth]||'로그인 확인 필요'
 if(!a.config||a.chatVersion!==1)return '모델 연결 필요'
 if(!connected(a))return '업무함 확인 대기'
 return presenceName(a)
}
const pcOnline=label=>label==='접속 중'||label==='업무 중'
function paintService(root){
 const report=root.report
 for(const node of root.querySelectorAll('[data-pc-person]')){
  const a=team.find(t=>t.id===node.dataset.pcPerson)
  const label=a?seatStatusPC(a,report):'명단 변경'
  node.textContent=root.failed?'확인 실패':label
  node.dataset.presence=root.failed?'offline':pcOnline(label)?staffPresence(a):'other'
  const trial=node.parentElement.querySelector('.testSeat')
  trial.hidden=node.dataset.presence!=='online'
  const recent=node.parentElement.querySelector('.recentPC')
  const reply=a&&state.log.findLast(m=>m.from===a.id&&m.replyTo)
  recent.textContent=reply?'최근 답장 '+chatDate(reply.time):'최근 대화에 답장 기록 없음'
  recent.hidden=!pcOnline(label)||root.failed
 }
 for(const node of root.querySelectorAll('[data-provider-check]')){
  const key=node.dataset.providerCheck
  const auth=report?.services[key]
  node.textContent=root.failed?'연결 확인 실패':report?pcLabels[auth]+' · 연결 확인 '+subMembers(key).filter(a=>pcOnline(seatStatusPC(a,report))).length+'/'+subMembers(key).length+'명':'로그인 확인 중…'
  node.dataset.ok=String(auth==='ok')
 }
}
async function inspectPanel(root){
 if(root.busy||!root.isConnected||!modal.open)return
 root.busy=true
 const b=root.querySelector('.recheck')
 b.disabled=true;b.textContent='연결 확인 중…'
 try{
  root.report=await pcCall('status')
  root.failed=false
  b.textContent=new Date(root.report.checked).toLocaleTimeString('ko-KR')+' 확인 · 다시 확인'
 }catch{root.failed=true;b.textContent='확인 실패 · 다시 확인'}
 finally{root.busy=false;b.disabled=false;paintService(root)}
}
async function testSeat(a,b){
 if(!await inlineCheck(a.name+'에게 전체 채팅으로 답장 테스트를 1회 요청할까요? AI 구독 사용량이 차감될 수 있어요.'))return
 b.disabled=true
 try{
  await api('send',{text:'@'+a.name+' 연결 테스트입니다. 이름과 함께 한 줄로 답해주세요.',testSeat:a.id,expectedOffice:state.officeCode})
  if(b.isConnected&&modal.open){modal.close();conversations.enter('')}
  await refresh()
 }catch(e){err(e)}finally{b.disabled=false}
}
function initRollCall(){
 const button=document.createElement('button')
 button.id='rollCall';button.type='button';button.textContent='접속 확인';button.title='답장을 받으려면 전체 채팅에 출석체크를 입력하세요.'
 $('members').before(button)
 const box=document.createElement('div')
 box.id='rollResult';box.hidden=true;box.setAttribute('aria-live','polite')
 $('replyWatch').before(box)
 button.onclick=rollCall
}
async function rollCall(){
 const b=$('rollCall'),box=$('rollResult')
 if(!b||b.disabled)return
 b.disabled=true;box.hidden=false;box.textContent='로그인과 직원 연결을 확인하고 있어요…'
 try{
  const report=await pcCall('status')
  await refresh()
  if(!$('lookup').hidden)throw Error('직원 명단을 불러오지 못했어요.')
  const people=team.filter(a=>a.kind==='guest')
  const groups=new Map()
  for(const a of people){
   const label=seatStatusPC(a,report)
   if(!groups.has(label))groups.set(label,[])
   groups.get(label).push(a.name)
  }
  box.replaceChildren()
  const n=(groups.get('접속 중')?.length||0)+(groups.get('업무 중')?.length||0)
  const count=people.filter(a=>Object.hasOwn(subscriptions,a.provider)).length
  put(box,'strong',state.off?'회사 퇴근 중':people.length?'출석체크 · 이 PC 연결 '+n+'/'+count+'명':'등록된 직원이 없어요.')
  put(box,'small',new Date(report.checked).toLocaleTimeString('ko-KR')+' 기준 · AI 호출 없음')
  for(const [label,names] of groups){
   const line=put(box,'p',label+' '+names.length+'명 · '+names.join(', '))
   line.dataset.presence=label==='업무 중'?'busy':['접속 중','외부 업무함 접속'].includes(label)?'online':'other'
  }
  put(box,'button','AI 연결 및 답장 테스트').onclick=showSubscriptions
  put(box,'button','직원 관리').onclick=()=>staffHub()
  officeMotion.enter(box,0,-6)
 }catch(e){box.textContent=e.name==='TimeoutError'?'연결 확인 시간이 초과됐어요. 다시 눌러 주세요.':'출석 확인 실패 · '+e.message}
 finally{
  b.disabled=false
  put(box,'button','닫기').onclick=()=>{box.hidden=true}
  box.scrollTop=0
 }
}
function showSubscriptions(){
 if(!state)return
 show('이 PC에서 AI 연결','<div id="pcPanel"></div>')
 const root=$('pcPanel'),room=state.officeCode
 if(!isDesktopPC){put(root,'p','구독 설정은 집 PC에서 열어 주세요.');return}
 put(root,'strong',state.title+' · '+room)
 if(devMode)activityButton(root,'모델 비교 · MCP 관리',()=>{openProjectDesk();$('desk').querySelector('.projectTools').open=true})
 put(root,'p','등록 직원 '+team.length+'명 · 대화 '+state.log.length+'건')
 if(devMode)put(root,'p','개발실 직원은 따로 등록됩니다. 기존 PC의 CLI 로그인은 그대로 사용할 수 있어요.')
 else if(!team.length&&!state.log.length)put(root,'p','기존 사무실은 설정에서 백업 파일을 불러오세요.')
 const recheck=put(root,'button','연결 확인 중…','option recheck')
 recheck.onclick=()=>inspectPanel(root)
 const setup=put(root,'details','')
 put(setup,'summary','CLI 설치 및 로그인')
 for(const [op,label] of [['install-codex','Codex 설치'],['login-codex','ChatGPT 로그인'],['install-agy','Antigravity 설치'],['login-agy','Google 로그인']]){
  const b=put(setup,'button',label,'option')
  b.onclick=async()=>{if(!await inlineCheck(label+'을 진행할까요?'))return;b.disabled=true;try{await pcCall(op);note.textContent='완료했어요.';await inspectPanel(root)}catch(e){note.textContent=e.message}finally{b.disabled=false}}
 }
 const guide=put(setup,'a','Antigravity 설치가 안 되면 공식 사이트 열기 ↗')
 guide.href='https://antigravity.google/';guide.target='_blank';guide.rel='noopener noreferrer'
 put(root,'p','연결 확인은 로그인과 업무함 접속을 검사해요. 답장 테스트는 전체 채팅에서 AI를 1회 호출해요.')
 const note=put(root,'p','','pcNote');note.setAttribute('role','status')
 if(state.off)note.textContent='퇴근 중에도 등록할 수 있어요. 연결은 출근 후 가능합니다.'
 for(const [key,sub] of Object.entries(subscriptions)){
  const box=put(root,'section','','pcService'),head=put(box,'div','','pcHead')
  head.innerHTML=serviceImage(sub.logo);put(head,'b',sub.name);put(head,'small',sub.tool)
  put(box,'b','로그인 확인 중…','authState').dataset.providerCheck=key
  const people=subMembers(key),choices=[]
  for(const a of people){
   const row=put(box,'div','','pcUser')
   if(pcSecret&&!connected(a)){
    const check=put(row,'input','');check.type='checkbox';check.setAttribute('aria-label',a.name+' 연결');check.checked=true;choices.push({a,check})
   }
   put(row,'span',a.name+' · '+a.role)
   put(row,'small','확인 중…').dataset.pcPerson=a.id
   const trial=put(row,'button','답장 테스트','testSeat')
   trial.hidden=true;trial.onclick=()=>testSeat(a,trial)
   put(row,'small','','recentPC').hidden=true
  }
  if(!people.length)put(box,'small','등록된 직원이 없어요.')
  put(box,'button','＋ '+sub.name+' 직원 추가','option').onclick=()=>hireStaff(key)
  if(state.off||!pcSecret||!choices.length)continue
  const button=put(box,'button','선택한 직원 연결','primary full')
  button.onclick=async()=>{
   const chosen=choices.filter(x=>x.check.checked).map(x=>x.a)
   if(people.length&&!chosen.length){note.textContent='직원을 선택하세요.';return}
   const controls=root.querySelectorAll('button,input');controls.forEach(x=>x.disabled=true)
   let count=0
   try{
    note.textContent=sub.name+' 로그인 확인 중…'
    await pcCall('check',{provider:key})
    if(!root.isConnected||!modal.open||state.officeCode!==room)return
    const pending=[]
    for(const a of chosen){
     if((await pcCall('resume',{provider:key,id:a.id})).ok)count++
     else pending.push(a)
    }
    if(!root.isConnected||!modal.open||state.officeCode!==room)return
    if(pending.length&&!await inlineCheck(pending.map(x=>x.name).join(', ')+' 직원을 이 PC로 옮길까요? 이전 PC의 해당 직원 연결은 해제됩니다. 대화와 조직 정보는 유지됩니다.')){note.textContent='이전을 취소했어요.';return}
    for(const a of pending){
     if(state.officeCode!==room)throw Error('사무실이 변경됐습니다.')
     note.textContent=a.name+' 연결 중…'
     const data=await api('pair-pc',{id:a.id,expectedOffice:room})
     await pcCall('bind',{...data,provider:key,fresh:!a.config||a.chatVersion!==1});count++
    }
    await refresh()
    if(root.isConnected&&modal.open){showSubscriptions();$('pcPanel').querySelector('.pcNote').textContent=sub.name+' 직원 '+count+'명 연결 완료'}
   }catch(e){note.textContent=(count?count+'명 연결 완료. ':'')+e.message;await refresh()}
   finally{controls.forEach(x=>x.disabled=false)}
  }
 }
 inspectPanel(root)
 const timer=setInterval(()=>{
  if(!root.isConnected||!modal.open){clearInterval(timer);return}
  if(!document.hidden&&!root.querySelector('.primary:disabled'))inspectPanel(root)
 },30000)
}
