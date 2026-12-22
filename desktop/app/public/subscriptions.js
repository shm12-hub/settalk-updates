const subscriptions={
 codex:{name:'ChatGPT',tool:'Codex',logo:8,role:devMode?'개발 · 코드 작성':'기획',level:devMode?2:1,pic:0},
 agy:{name:'Gemini',tool:'Antigravity',logo:5,role:devMode?'기획 · 코드 검토':'검토',level:4,pic:4}
}
function subMembers(key){
 return team.filter(a=>a.kind==='guest'&&a.provider===key)
}
const pcSecret=isDesktopPC
async function pcCall(op,info={}){
 const r=await fetch('/local/pc/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...info,room:state.officeCode})})
 const result=await r.json()
 if(!r.ok)throw Error(result.error||'PC 연결을 확인하세요.')
 return result
}
function updateSubscriptions(){
 if(state&&sessionStorage.getItem('settalkOpen')==='yes'&&!modal.open){
  sessionStorage.removeItem('settalkOpen');queueMicrotask(()=>{if(!modal.open)showSubscriptions()})
 }
 for(const node of modal.querySelectorAll('[data-pc-person]')){
  const a=team.find(t=>t.id===node.dataset.pcPerson)
  if(a)node.textContent=connected(a)?'접속 중':'오프라인'
 }
}
function showSubscriptions(){
 if(!state)return
 show('이 PC에서 AI 연결','<div id="pcPanel"></div>')
 const root=$('pcPanel'),room=state.officeCode
 if(!isDesktopPC){put(root,'p','구독 설정은 집 PC에서 열어 주세요.');return}
 put(root,'strong',state.title+' · '+room)
 put(root,'p','등록 직원 '+team.length+'명 · 대화 '+state.log.length+'건')
 if(devMode)put(root,'p','개발실 직원은 따로 등록됩니다. 기존 PC의 CLI 로그인은 그대로 사용할 수 있어요.')
 else if(!team.length&&!state.log.length)put(root,'p','기존 사무실은 설정에서 백업 파일을 불러오세요.')
 const setup=put(root,'details','')
 put(setup,'summary','CLI 설치 및 로그인')
 for(const [op,label] of [['install-codex','Codex 설치'],['login-codex','ChatGPT 로그인'],['install-agy','Antigravity 설치'],['login-agy','Google 로그인']]){
  const b=put(setup,'button',label,'option')
  b.onclick=async()=>{if(!confirm(label+'을 진행할까요?'))return;b.disabled=true;try{await pcCall(op);note.textContent='완료했어요. 직원 연결을 눌러 주세요.'}catch(e){note.textContent=e.message}finally{b.disabled=false}}
 }
 const guide=put(setup,'a','Antigravity 설치가 안 되면 공식 사이트 열기 ↗')
 guide.href='https://antigravity.google/';guide.target='_blank';guide.rel='noopener noreferrer'
 put(root,'p','연결할 직원을 선택하세요. AI 응답에는 해당 계정의 구독 사용량이 차감돼요.')
 const note=put(root,'p','','pcNote');note.setAttribute('role','status')
 if(state.off)note.textContent='퇴근 중에도 등록할 수 있어요. 연결은 출근 후 가능합니다.'
 for(const [key,sub] of Object.entries(subscriptions)){
  const box=put(root,'section','','pcService'),head=put(box,'div','','pcHead')
  head.innerHTML=serviceImage(sub.logo);put(head,'b',sub.name);put(head,'small',sub.tool)
  const people=subMembers(key),choices=[]
  for(const a of people){
   const row=put(box,'label','','pcUser')
   if(pcSecret&&!connected(a)){
    const check=put(row,'input','');check.type='checkbox';check.checked=true;choices.push({a,check})
   }
   put(row,'span',a.name+' · '+a.role)
   put(row,'small',connected(a)?'접속 중':'오프라인').dataset.pcPerson=a.id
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
    if(pending.length&&!confirm(pending.map(x=>x.name).join(', ')+' 직원을 이 PC로 옮길까요? 이전 PC의 해당 직원 연결은 해제됩니다. 대화와 조직 정보는 유지됩니다.')){note.textContent='이전을 취소했어요.';return}
    for(const a of pending){
     if(state.officeCode!==room)throw Error('사무실이 변경됐습니다.')
     note.textContent=a.name+' 연결 중…'
     const data=await api('pair-pc',{id:a.id,expectedOffice:room})
     await pcCall('bind',{...data,provider:key,fresh:!a.config||a.chatVersion!==1});count++
    }
    await refresh()
    if(root.isConnected){showSubscriptions();$('pcPanel').querySelector('.pcNote').textContent=sub.name+' 직원 '+count+'명 연결 완료'}
   }catch(e){note.textContent=(count?count+'명 연결 완료. ':'')+e.message;await refresh()}
   finally{controls.forEach(x=>x.disabled=false)}
  }
 }
}
