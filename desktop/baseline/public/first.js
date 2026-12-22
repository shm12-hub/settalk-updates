function firstRun(){
 show('셋톡 시작하기','<div id="firstRun"></div>')
 const box=$('firstRun')
 const message=put(box,'p','기존 사무실을 이 PC에서 이어서 사용할 수 있어요.')
 message.setAttribute('aria-live','polite')
 const main=put(box,'button','기존 사무실 가져오기','primary full')
 const file=put(box,'input','');file.type='file';file.accept='.json';file.hidden=true
 const choose=put(box,'button','백업 파일 직접 선택','option')
 choose.hidden=true;choose.onclick=()=>file.click()
 const fresh=put(box,'button','새 사무실 시작','option')
 fresh.onclick=()=>{localStorage.personalStarted='yes';modal.close()}
 let timer,busy=false,waiting=false
 const clean=()=>clearInterval(timer)
 modal.addEventListener('close',clean,{once:true})
 async function load(op,data){
  busy=true;main.disabled=choose.disabled=fresh.disabled=true
  try{
   await localAction(op,data)
   clean();localStorage.personalStarted='yes'
   await refresh()
   show('사무실을 가져왔어요','<div id="migrated"></div>')
   const b=$('migrated')
   put(b,'strong',state.title+' · 직원 '+state.team.length+'명')
   put(b,'p','두 곳에서 중복 실행되지 않도록 이전 기기에서 셋톡을 종료한 뒤 이 PC에서 출근하세요. 외부 팀장은 새 업무함 링크가 필요합니다.')
   put(b,'button','이 PC에서 일괄 출근','primary full').onclick=()=>{staffHub();$('crewClock')?.click()}
   put(b,'button','나중에','option').onclick=()=>modal.close()
  }catch(e){err(e);main.disabled=choose.disabled=fresh.disabled=false;busy=false}
 }
 file.onchange=async()=>{
  try{
   const f=file.files[0];if(!f||busy)return
   if(f.size>96000000)throw Error('파일 크기를 확인해 주세요.')
   const v=JSON.parse(await f.text())
   if(!['settalk-personal-v1','settalk-move-v1'].includes(v.format))throw Error('셋톡에서 내보낸 파일을 선택하세요.')
   if(confirm(v.data.title+' · 직원 '+v.data.team.length+'명, 대화 '+v.data.log.length+'건을 가져올까요?'))await load('import',v)
  }catch(e){err(e)}finally{file.value=''}
 }
 async function find(){
  if(!box.isConnected||!modal.open){clean();return}
  if(busy||document.hidden)return
  try{
   const v=await localAction('candidate')
   if(busy||!box.isConnected||!v?.id)return
   clean();waiting=false
   message.textContent=v.title+' · 직원 '+v.people+'명 · 대화 '+v.count+'건\n'+new Date(v.time).toLocaleString('ko-KR')+' 저장 · '+v.name+'\n직접 내보낸 파일이 맞는지 확인하세요.'
   main.textContent='이 사무실 가져오기'
   main.onclick=()=>load('restore-candidate',{id:v.id})
   choose.hidden=false
  }catch{choose.hidden=false}
 }
 main.onclick=async()=>{
  if(waiting)return
  waiting=true;choose.hidden=false
  message.textContent='기존 사무실에서 ‘내 PC에 저장’을 눌러 주세요. 다운로드 폴더에 저장하면 자동으로 찾아요.'
  main.textContent='백업 파일을 기다리고 있어요'
  try{await localAction('open-export')}catch{window.open('https://settalk-office-7q4m.shm3754.chatgpt.site/export.html','_blank','noopener')}
  if(box.isConnected)timer=setInterval(find,1800)
 }
 choose.hidden=false
 find()
}
function offerUpdate(){
 if(devMode)return
 if(!isDesktopPC)return
 const poll=async()=>{
  try{
   const v=await localAction('update')
   if(v.ready&&!$('applyVersion'))put($('levels'),'span',v.tag+' · 다음 실행 때 업데이트','projectLink').id='applyVersion'
  }catch{}
 }
 setTimeout(poll,5000);setInterval(poll,300000)
}
function updatePanel(panel){
 const group=put(panel,'details','')
 put(group,'summary','자동 업데이트')
 const note=put(group,'p','상태 확인 중…')
 put(group,'p','셋톡을 열 때와 6시간마다 변경된 파일을 받아 서명을 확인합니다. 작업을 마친 뒤 셋톡을 완전히 종료하고 바탕화면의 셋톡 자동 업데이트 바로가기를 다시 열면 적용됩니다.')
 const check=put(group,'button','지금 확인','option')
 const toggle=put(group,'button','자동 업데이트 설정','option')
 let enabled
 async function load(mode){
  check.disabled=toggle.disabled=true
  try{
   const v=await localAction(mode?'configure-update':'update',{mode})
   enabled=v.enabled
   const msg=!enabled?'꺼짐':v.checking?'확인 중…':v.ready?v.tag+' 다운로드 완료 · 다음 실행에 적용':v.error||v.message||'준비 중'
   note.textContent='현재 '+v.version+' · '+msg+(enabled&&v.checked?' · '+new Date(v.checked).toLocaleString('ko-KR'):'')
   toggle.textContent=enabled?'자동 업데이트 끄기':'자동 업데이트 켜기'
   if(!enabled)$('applyVersion')?.remove()
   if(v.checking&&group.isConnected)setTimeout(()=>{if(group.isConnected)load()},1500)
  }catch(e){note.textContent=e.message}
  finally{check.disabled=!enabled;toggle.disabled=false}
 }
 check.onclick=()=>load('check')
 toggle.onclick=()=>load(enabled?'off':'on')
 load()
}
