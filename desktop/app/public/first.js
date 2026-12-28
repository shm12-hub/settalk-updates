function firstRun(){
 show('셋톡 시작하기','<div id="firstRun"></div>')
 const box=$('firstRun')
 const message=put(box,'p','처음이라면 새 사무실을 시작하세요. 이전 PC의 백업도 가져올 수 있어요.')
 message.setAttribute('aria-live','polite')
 const main=put(box,'button','기존 사무실 가져오기','option')
 const file=put(box,'input','');file.type='file';file.accept='.json';file.hidden=true
 const choose=put(box,'button','백업 파일 직접 선택','option')
 choose.hidden=true;choose.onclick=()=>file.click()
 const fresh=put(box,'button','새 사무실 시작','primary full')
 main.before(fresh)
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
   if(await inlineCheck(v.data.title+' · 직원 '+v.data.team.length+'명, 대화 '+v.data.log.length+'건을 가져올까요?'))await load('import',v)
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
let upgrading=false
async function applyUpdate(button,tag){
 if(upgrading)return
 upgrading=true;button.disabled=true
 const original=[...button.childNodes]
 try{
  if(!tag){
   button.textContent='업데이트 확인 중…'
   let v=await localAction('update')
   if(!v.enabled)throw Error('자동 업데이트가 꺼져 있어요. 업데이트 설정에서 켜 주세요.')
   if(!v.ready)v=await localAction('configure-update',{mode:'check'})
   if(!v.ready)throw Error(v.error||v.message||'확인 중입니다. 잠시 후 다시 눌러 주세요.')
   tag=v.tag
  }
  button.textContent='다시 시작 중…'
  const result=await localAction('restart-update',{tag,keepWindow:true})
  if(result?.ok&&result.manual){
   show('업데이트 준비 완료','<p>이전 시작 프로그램을 종료합니다. 이 창을 닫고 바탕화면의 ‘셋톡 자동 업데이트’를 한 번 열어 주세요.</p>',true)
   put(modal,'button','이 창 닫기','option').onclick=()=>window.close()
   return
  }
  if(!result?.ok||!result.relaunch)throw Error('재시작 준비를 확인하지 못했어요.')
  show('셋톡 업데이트','<p id="relaunchStatus" role="status">셋톡을 다시 시작하고 있어요. 이 창을 열어 두세요.</p>',true)
  const status=$('relaunchStatus')
  const started=Date.now()
  while(/^[a-f0-9]{64}$/.test(result.returnKey||'')&&Date.now()-started<45000){
   await new Promise(resolve=>setTimeout(resolve,500))
   if(Date.now()-started>10000)status.textContent='재연결을 기다리고 있어요. 별도 창이 열리면 그 창을 사용하세요.'
   try{
    const response=await fetch('/resume-window',{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(2500),headers:{'X-SetTalk-Return':result.returnKey}})
    if(!response.ok)continue
    const {session}=await response.json()
    if(!/^[a-f0-9]{64}$/.test(session||''))continue
    sessionStorage.personal=session
    let current
    try{current=await localAction('update')}catch{}
    if('v'+current?.version!==tag){
     status.textContent='요청한 버전 '+tag+' · 실행 버전 '+(current?.version||'확인 불가')+' · 적용 여부를 확인하세요. 자동으로 다시 설치하지 않습니다.'
     put(modal,'button','현재 사무실 열기','option').onclick=()=>location.reload()
     return
    }
    status.textContent=tag+' 실행 확인 · 사무실을 다시 엽니다.'
    location.reload()
    return
   }catch{}
  }
  status.textContent='재연결 시간이 초과됐어요. 새 창이 없으면 이 창을 닫고 바탕화면에서 셋톡을 여세요. 버전이 그대로면 업데이트 버튼을 다시 누르지 말고 최신 설치 파일을 실행하세요.'
  put(modal,'button','이 창 닫기','option').onclick=()=>window.close()
 }catch(e){
  upgrading=false;button.disabled=false;button.replaceChildren(...original)
  if(modal.open)err(e);else officeNotice(e.message)
 }
}
function offerUpdate(){
 if(!isDesktopPC)return
 const poll=async()=>{
  try{
   const v=await localAction('update')
   if(!v.ready||!v.enabled){$('applyVersion')?.remove();return}
   if(!$('applyVersion')){
    const b=put(document.querySelector('header'),'button','업데이트','updateReady')
    $('officeMenu').before(b)
    b.id='applyVersion';b.type='button';b.onclick=()=>applyUpdate(b,v.tag);b.title=v.tag+' 업데이트 및 재시작'
   }
  }catch{}
 }
 setTimeout(poll,5000);setInterval(poll,300000)
}
function updatePanel(panel){
 const group=put(panel,'details','');group.dataset.deviceSection='update'
 put(group,'summary','자동 업데이트 · 공식 채널')
 const note=put(group,'p','상태 확인 중…')
 put(group,'p','셋톡을 열 때와 6시간마다 변경된 파일을 받아 서명을 확인합니다. 업데이트 버튼을 누르면 진행 중인 업무를 확인하고 다시 시작합니다.')
 const check=put(group,'button','업데이트 및 재시작','primary full')
 const toggle=put(group,'button','자동 업데이트 설정','option')
 let enabled
 async function load(mode){
  check.disabled=toggle.disabled=true
  try{
   const v=await localAction(mode?'configure-update':'update',{mode})
   enabled=v.enabled
   const msg=!enabled?'꺼짐':v.checking?'확인 중…':v.ready?v.tag+' 다운로드 완료':v.error||v.message||'준비 중'
   note.textContent='설치 버전 '+v.version+' · '+msg+(enabled&&v.checked?' · '+new Date(v.checked).toLocaleString('ko-KR'):'')
   toggle.textContent=enabled?'자동 업데이트 끄기':'자동 업데이트 켜기'
   if(!enabled)$('applyVersion')?.remove()
   if(v.checking&&group.isConnected)setTimeout(()=>{if(group.isConnected)load()},1500)
  }catch(e){note.textContent=e.message}
  finally{check.disabled=!enabled;toggle.disabled=false}
 }
 check.onclick=()=>applyUpdate(check)
 toggle.onclick=()=>load(enabled?'off':'on')
 load()
}
