const subscriptions={
 codex:{name:'ChatGPT',tool:'Codex',logo:8,role:'기획',level:1,pic:0},
 agy:{name:'Gemini',tool:'Antigravity',logo:5,role:'검토',level:4,pic:4}
}
function subMembers(key){
 return team.filter(a=>a.kind==='guest'&&a.provider===key&&a.chatVersion===1)
}
const pcStart=/^#desktop=([a-f0-9]{64})$/.exec(location.hash)
if(pcStart){
 sessionStorage.setItem('settalkPC',pcStart[1]);sessionStorage.setItem('settalkOpen','yes')
 history.replaceState(null,'',location.pathname)
}
const pcSecret=sessionStorage.getItem('settalkPC')
const pcUrl='http://127.0.0.1:39167/'
function pcHex(a){return Array.from(new Uint8Array(a),v=>v.toString(16).padStart(2,'0')).join('')}
async function pcCall(op,info={}){
 const payload={...info,room:state.officeCode}
 const request=async (name,body,token)=>{
  try{
   const resp=await fetch(pcUrl+name,{method:'POST',headers:{'Content-Type':'application/json',...(token?{'X-SetTalk':token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(name==='hello'?4500:50000),credentials:'omit',redirect:'error'})
   return await resp.json()
  }catch{throw Error('셋톡 앱에서 ‘이 PC에서 직원 연결’을 누르고 브라우저의 로컬 네트워크 접근을 허용하세요.')}
 }
 if(!pcSecret)throw Error('셋톡 앱에서 ‘이 PC에서 직원 연결’을 눌러 주세요.')
 const challenge=pcHex(crypto.getRandomValues(new Uint8Array(16)))
 const hello=await request('hello',{challenge})
 const expected=pcHex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pcSecret+challenge)))
 if(hello.proof!==expected)throw Error('이 창의 PC 연결이 만료됐어요. 셋톡 앱에서 다시 열어 주세요.')
 const result=await request(op,payload,pcSecret)
 if(result.error)throw Error(result.error)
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
 put(root,'strong',state.title+' · '+room)
 put(root,'p','등록 직원 '+team.length+'명 · 대화 '+state.log.length+'건')
 if(!team.length&&!state.log.length){
  put(root,'p','이 계정에는 등록된 직원과 대화가 없어요. 원래 사무실 번호와 다르면 계정을 확인하세요.')
  const logout=put(root,'a','다른 계정으로 로그인','full download');logout.href='/signout-with-chatgpt?return_to=%2F'
 }
 if(!pcSecret){
  const link=put(root,'a','Windows용 셋톡 설치','primary full download')
  link.href='/SetTalk-2.0-Windows-x64.zip';link.download='SetTalk-2.0-Windows-x64.zip'
  put(root,'p','압축을 풀고 SetTalk.exe에서 설치와 로그인을 마친 뒤 ‘이 PC에서 직원 연결’을 누르세요.')
 }else put(root,'p','연결할 직원을 선택하세요. AI 응답에는 해당 계정의 구독 사용량이 차감돼요.')
 const note=put(root,'p','','pcNote');note.setAttribute('role','status')
 if(state.off){note.textContent='회사 메뉴에서 먼저 출근하세요.';return}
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
  if(!pcSecret||(!choices.length&&people.length))continue
  const button=put(box,'button',people.length?'선택한 직원 연결':sub.name+' 직원 추가 및 연결','primary full')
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
    if(!people.length){
     if(!team.length&&!state.log.length&&!confirm(room+' 사무실에 저장된 기록이 없어요. 이 사무실에 새 직원을 추가할까요?')){note.textContent='계정을 확인하세요.';return}
     const result=await api('invite',{name:sub.name,role:sub.role,provider:key,pic:sub.pic,level:sub.level,expectedOffice:room})
     await pcCall('bind',{...result,provider:key,fresh:true});count++
    }
    for(const a of pending){
     if(state.officeCode!==room)throw Error('사무실이 변경됐습니다.')
     note.textContent=a.name+' 연결 중…'
     const data=await api('pair-pc',{id:a.id,expectedOffice:room})
     await pcCall('bind',{...data,provider:key});count++
    }
    await refresh()
    if(root.isConnected){showSubscriptions();$('pcPanel').querySelector('.pcNote').textContent=sub.name+' 직원 '+count+'명 연결 완료'}
   }catch(e){note.textContent=(count?count+'명 연결 완료. ':'')+e.message;await refresh()}
   finally{controls.forEach(x=>x.disabled=false)}
  }
 }
}
