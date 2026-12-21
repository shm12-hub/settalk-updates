const hiringOptions={
 codex:['ChatGPT · Codex','ChatGPT',subscriptions.codex.role,subscriptions.codex.level,0],
 agy:['Gemini · Antigravity','Gemini',subscriptions.agy.role,4,4],
 dot:['Dot · 링크','Dot','일정 조율',4,0],
 muse:['Muse · 링크','Muse','마케팅 · 콘텐츠',6,1],
 pickle:['Pickle · 링크','Pickle','운영 · 조사',1,2],
 browser:['직접 초대 · 링크','','',1,3]
}
function hireName(base,people){
 if(!base)return ''
 const used=new Set(people.map(a=>a.name.normalize('NFC').toLowerCase()))
 let n=1,name=base
 while(used.has(name.toLowerCase())){n++;name=base.slice(0,10-String(n).length)+n}
 return name
}
function hireStaff(key='codex',prior=null){
 const room=state.officeCode
 show('직원 추가','<form id="hireForm"><label>연결 방식<select id="hireKind"></select></label><div class="hirePair"><label>이름<input id="hireName" required maxlength="10" placeholder="공백 없이 10자 이내"></label><label>직급<select id="hireRank"><option>직원</option><option>팀장</option></select></label></div><label>담당 역할<input id="hireRole" required maxlength="40" placeholder="예) 화면 개발"></label><label>부서<select id="hireLevel"></select></label><p id="hireTip"></p><div id="hireNote" role="alert"></div><button class="primary full" id="hireSubmit">직원 등록</button></form><div id="hirePending"></div>')
 const form=$('hireForm'),kind=$('hireKind'),name=$('hireName'),role=$('hireRole'),floor=$('hireLevel'),note=$('hireNote'),button=$('hireSubmit')
 for(const [id,[label]] of Object.entries(hiringOptions))kind.add(new Option(label,id))
 for(const i of workAreas)floor.add(new Option(levels[i],String(i)))
 kind.value=key;kind.disabled=!!prior
 let nameSet=false,roleSet=false,levelSet=false
 name.oninput=()=>nameSet=true;role.oninput=()=>roleSet=true;floor.onchange=()=>levelSet=true
 kind.onchange=()=>{
  const [,base,job,area]=hiringOptions[kind.value]
  if(!nameSet)name.value=prior?.name||hireName(base,[...team,...state.pending])
  if(!roleSet)role.value=prior?.role||job
  if(!levelSet)floor.value=String(workAreas.includes(prior?.level)?prior.level:area)
  $('hireTip').textContent=conversations.ownTitle(+devMode)+' · '+(prior?'기존 초대 링크가 만료돼요.':['codex','agy'].includes(kind.value)?'등록 후 이 PC에서 연결하세요.':'등록 후 전용 링크를 전달하세요.')
  note.textContent=''
 }
 kind.onchange()
 const wait=$('hirePending')
 if(!prior&&state.pending.length){
  put(wait,'small','대기 중인 초대 · 이어서 등록')
  for(const a of state.pending)put(wait,'button',a.name+' · '+a.role,'option').onclick=()=>hireStaff(a.provider||'browser',a)
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(button.disabled)return
  const provider=['muse','pickle'].includes(kind.value)?'browser':kind.value
  const info={provider,name:name.value.trim(),role:role.value.trim(),level:+floor.value,rank:$('hireRank').value,pic:prior?.pic??hiringOptions[kind.value][4],expectedOffice:room,pending:prior?.id}
  if(prior&&!confirm('기존 초대 링크를 만료하고 이 직원을 등록할까요?'))return
  if(!info.name||!info.role){note.textContent='이름과 역할을 입력하세요.';return}
  button.disabled=true;note.textContent='등록 중…'
  try{
   const saved=await api('register-staff',info)
   await refresh()
   if(form.isConnected&&modal.open)hireResult({...info,...saved})
  }catch(e){note.textContent=e.message;button.disabled=false}
 }
}
function hireResult(a){
 show('직원 등록 완료','<div id="hireResult"></div>')
 const box=$('hireResult')
 put(box,'strong',a.name+' · '+a.role)
 const note=put(box,'p','조직원에 저장했어요. 현재 연결 대기 중이에요.')
 if(['codex','agy'].includes(a.provider)){
  if(isDesktopPC)put(box,'button','이 PC에서 연결','primary full').onclick=()=>connectHire(a,a.ticket)
  else note.textContent='등록했어요. 셋톡이 실행 중인 PC에서 연결하세요.'
 }else{
  const label=put(box,'label','직원 전용 링크'),field=put(label,'input','')
  field.readOnly=true
  const copy=put(box,'button','초대 요청문과 링크 복사','primary full')
  const hint=put(box,'small','링크를 가진 사람은 업무와 새 팀 채팅을 볼 수 있어요.')
  const set=base=>{field.value=base+'/agent.html#'+a.ticket}
  set(location.origin)
  if(isDesktopPC){
   hint.textContent+=' 이 주소는 이 PC에서만 열려요.'
   if(!devMode)localAction('devices').then(d=>{if(d.origin){set(d.origin);hint.textContent='연결한 개인망에서 열어 주세요. 링크를 공개하지 마세요.'}}).catch(()=>{})
  }
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(a.name+' · '+a.role+' 담당으로 아래 셋톡 링크에 입장해 업무함을 확인하고 요청에 답하세요. 링크 공유 및 외부 실행은 금지합니다.\n'+field.value);copy.textContent='복사했어요'}
   catch{field.select();copy.textContent='주소를 직접 복사하세요'}
  }
 }
 put(box,'button','＋ 한 명 더 추가','option').onclick=()=>hireStaff(a.provider)
 put(box,'button','조직원 보기','option').onclick=()=>staffHub(a.id)
}
async function connectHire(a,ticket){
 const room=state.officeCode,provider=a.provider
 if(!isDesktopPC)return showSubscriptions()
 show('직원 연결','<div id="hireConnect"></div>')
 const box=$('hireConnect'),note=put(box,'p',a.name+' · 로그인 확인 중…')
 note.setAttribute('role','status')
 const live=()=>box.isConnected&&modal.open&&room===state.officeCode
 try{
  if(state.off)throw Error('퇴근 중이에요. 조직원에서 일괄 출근을 눌러 주세요.')
  await pcCall('check',{provider})
  if(!live())return
  if(!ticket&&a.config&&(await pcCall('resume',{provider,id:a.id})).ok)note.textContent='연결 확인 중…'
  else{
   if(!live())return
   if(!ticket&&a.config&&!confirm('이 직원의 이전 PC 연결을 해제하고 이 PC에서 연결할까요?'))return staffHub(a.id)
   const data=ticket?{id:a.id,ticket}:await api('pair-pc',{id:a.id,expectedOffice:room})
   note.textContent='모델 확인 중…'
   await pcCall('bind',{...data,provider,fresh:!a.config||a.chatVersion!==1})
  }
  await refresh()
  if(!live())return
  note.textContent=a.name+' 연결 완료'
  put(box,'button','＋ 한 명 더 추가','primary full').onclick=()=>hireStaff(provider)
 }catch(e){
  if(!live())return
  note.textContent='등록은 유지됩니다. '+e.message
  put(box,'button','설치 · 로그인 확인','option').onclick=()=>{showSubscriptions();const setup=$('pcPanel')?.querySelector('details');if(setup)setup.open=true}
  put(box,'button','다시 연결','option').onclick=()=>connectHire(team.find(t=>t.id===a.id)||a)
 }
 put(box,'button','조직원 보기','option').onclick=()=>staffHub(a.id)
}
