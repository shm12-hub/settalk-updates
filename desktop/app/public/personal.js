const isDesktopPC=location.hostname==='127.0.0.1'
const isManagedDevice=!isDesktopPC&&new URLSearchParams(location.search).get('manage')==='1'
if(isManagedDevice)document.querySelector('link[rel=manifest]')?.setAttribute('href','/managed.webmanifest')
const canManage=isDesktopPC||isManagedDevice
const devMode=canManage&&new URLSearchParams(location.search).get('space')==='development'
const officeId=devMode?new URLSearchParams(location.search).get('office')||'':''
let extraOffices=[]
function officePicker(){
 const h=$('title')
 if(!canManage){h.textContent=state.title;return}
 if(!h.querySelector('select')){
  h.style.cssText='position:relative;cursor:pointer;min-width:82px;white-space:nowrap'
  put(h,'span','')
  const pick=put(h,'select','')
  pick.setAttribute('aria-label','사무실 전환')
  pick.style.cssText='position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0'

  pick.value=officeId||(devMode?'development':'main')
  pick.onchange=async ()=>{
   const target=pick.value
   pick.value=officeId||(devMode?'development':'main')
   if(($('msg')?.value?.trim()||['deskText','deskMust','deskCriteria'].some(id=>$(id)?.value?.trim())||modal.open)&&!await inlineCheck('입력 중인 내용은 저장되지 않아요. 사무실을 전환할까요?'))return
   if(target==='add')return location.replace('/choose.html#add')
   const url=new URL('/office.html'+(target==='main'?'':'?space=development'+(target==='development'?'':'&office='+target)),location.origin)
   if(isManagedDevice)url.searchParams.set('manage','1')
   location.replace(url.href)
  }
 }
 const picker=h.querySelector('select')
 const stamp=JSON.stringify(extraOffices)
 if(picker.dataset.list!==stamp){
  picker.dataset.list=stamp
  picker.replaceChildren(new Option('수익 사무실','main'),new Option('개발 사무실','development'),...extraOffices.map(o=>new Option(o.title,o.id)),...(isDesktopPC?[new Option('＋ 사무실 추가','add')]:[]))
  picker.value=officeId||(devMode?'development':'main')
 }
 const opts=picker.options
 if(opts&&typeof conversations!=='undefined')for(let i=0;i<2;i++)opts[i].textContent=!officeId&&i===Number(devMode)&&state.title!=='우리 사무실'?state.title:conversations.ownTitle(i)
 h.firstChild.textContent=(!state.named&&!devMode&&state.title==='우리 사무실'?'수익 사무실':state.title)+' ▾'
 h.title='사무실 전환 · '+state.title
}
let pairing=Promise.resolve()
;(()=>{
 const pair=/^#pair=([a-f0-9]{64})$/.exec(location.hash)
 if(pair&&!isDesktopPC){
  history.replaceState(null,'',location.pathname+location.search)
  pairing=fetch('/local/pair',{method:'POST',headers:{'x-pair':pair[1]}}).then(r=>r.json()).then(v=>{
   if(v.ok)sessionStorage.removeItem("personal")
   else officeNotice('연결 시간이 지났어요. PC에서 새 링크를 발급하세요.')
  }).catch(()=>officeNotice('개인망 연결을 확인하세요.'))
 }
 const launch=/^#launch=([a-f0-9]{64})$/.exec(location.hash)
 if(launch&&isDesktopPC){
  history.replaceState(null,'',location.pathname+location.search)
  sessionStorage.removeItem('personal')
  pairing=fetch('/auth/exchange',{method:'POST',headers:{'x-launch':launch[1]},redirect:'error',signal:AbortSignal.timeout(10000)}).then(async r=>{
   if(!r.ok)throw Error()
   sessionStorage.personal=(await r.json()).session
  }).catch(()=>officeNotice('연결 시간이 지났습니다. 셋톡을 다시 열어 주세요.'))
 }
 const m=/^#local=([a-f0-9]{64})$/.exec(location.hash)
 if(m&&isDesktopPC){sessionStorage.personal=m[1];history.replaceState(null,'',location.pathname+location.search)}
 const orig=window.fetch.bind(window)
 window.fetch=async(url,opts={})=>{
  await pairing
  if(typeof url==='string'&&/^\/(api|local)\//.test(url)){
   const headers=new Headers(opts.headers)
   if(officeId)headers.set('X-SetTalk-Office',officeId)
   if(devMode)headers.set('X-SetTalk-Space','development')
   if(isDesktopPC&&sessionStorage.personal)headers.set('X-Office',sessionStorage.personal)
   opts={...opts,headers,redirect:'error'}
  }
  return orig(url,opts)
 }
})()
async function localAction(op,data={}){
 const r=await fetch('/local/'+op,{signal:op==='room-feed'?AbortSignal.timeout(12000):undefined,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const v=await r.json()
 if(!r.ok)throw Error(v.error||'실행 파일로 다시 열어 주세요.')
 return v
}
function personalPanel(panel){
 if(!panel?.append||panel!==$('pcPrefs'))return settings('pc')
 const empty=!state.team.length&&!state.log.length&&!state.pilot&&!state.history.length&&!state.cards.length&&!state.notes.length&&!state.reports?.length&&!state.huddle?.messages?.length&&!state.pending?.length

 const top=put(panel,'div','');top.id='personal'
 if(!devMode)put(panel,'button','에이전트 사진 직접 받기','option').onclick=profilePanel
 put(panel,'strong',state.title+' · 직원 '+state.team.length+'명')
 put(panel,'p','이 PC에 자동 저장됩니다. 창을 닫아도 직원은 계속 실행됩니다.')
 const usage=put(panel,'small','')
 localAction('usage').then(({used,limit})=>{
  usage.textContent='사무실 기록 '+(used/1048576).toFixed(2)+' / '+(limit/1048576).toFixed(0)+' MiB · 이미지 제외'
  if(used>=limit*0.8)usage.textContent+=' · 기록을 백업하고 완료된 카드를 정리하세요.'
 }).catch(()=>{usage.hidden=true})
 if(empty&&!devMode){
  put(panel,'button','기존 사무실 가져오기','primary full').onclick=firstRun
 }else{
  put(panel,'button','기록 내보내기','option').onclick=async()=>{
   try{const v=await localAction('export'),a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(v)],{type:'application/json'}));a.download=(devMode?'SetTalk-Dev-':'SetTalk-')+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   }catch(e){err(e)}
  }
  put(panel,'small','저장된 대화와 문서가 포함됩니다. 로그인 키와 별도 업로드한 이미지는 제외됩니다.')
 }
 if(devMode){
  mobilePanel(top)
  updatePanel(top)
  put(panel,'p','기록은 이 PC에 저장돼요.')
  if(empty&&!state.development&&!state.devHistory?.length){
   const file=put(panel,'input','');file.type='file';file.accept='.json';file.hidden=true
   put(panel,'button','개발실 백업 가져오기','option').onclick=()=>file.click()
   file.onchange=async()=>{try{if(file.files[0]?.size>96000000)throw Error('파일 크기를 확인하세요.');if(file.files[0]){await localAction('import',JSON.parse(await file.files[0].text()));location.reload()}}catch(e){err(e)}finally{file.value=''}}
  }
  return
 }
 if(!empty){
  const move=put(panel,'details','')
  put(move,'summary','서버 PC로 이전')
  put(move,'p','진행 중인 일을 마친 후 퇴근하고 동기화를 해제하세요. 이전 파일에 대화, 카드 이미지(합계 65MB까지), 모바일 처리 기록이 들어갑니다. 원본 PC는 완전히 종료하고 새 PC의 빈 사무실에서 백업 파일 직접 선택을 누르세요. 로그인과 직원 연결은 다시 설정하세요.')
  put(move,'button','이전 파일 저장','option').onclick=async()=>{
   try{
    const v=await localAction('transfer'),a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(v)],{type:'application/json'}))
    a.download='SetTalk-Move-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   }catch(e){err(e)}
  }
 }
 const cloud=mobilePanel(top)
 const connect=put(cloud,'button','Tailscale로 전체 화면 연결','option')
 connect.onclick=()=>{
  show('내 기기 연결','<div id="mobileSetup"></div>')
  const box=$('mobileSetup')
  put(box,'p','PC와 휴대기기에서 같은 개인 Tailscale 계정으로 로그인하세요. PC가 켜져 있고 셋톡이 실행 중일 때 사용할 수 있어요.')
  const link=put(box,'a','Tailscale 설치');link.href='https://tailscale.com/download';link.target='_blank';link.rel='noopener'
  const help=put(box,'details','')
  put(help,'summary','연결이 안 될 때')
  put(help,'p','Tailscale에서 HTTPS와 MagicDNS를 켜 주세요. 셋톡은 개인망의 18443 포트를 사용해요. 공개 공유는 필요 없어요.')
  const docs=put(help,'a','Tailscale Serve 설정 안내')
  docs.href='https://tailscale.com/kb/1312/serve';docs.target='_blank';docs.rel='noopener'
  put(box,'p','연결은 30일간 유지됩니다. 카드 변경과 관리 작업은 인증 후 15분 동안만 가능합니다.')
  const title=put(box,'input');title.placeholder='기기 이름 · 예) 내 iPad';title.maxLength=30
  const manage=put(box,'select');manage.setAttribute('aria-label','기기 권한')
  for(const [v,label] of [['view','조회만'],['work','업무 · 기본 사무실'],['manage','관리 · 전체 사무실과 자동화']])manage.add(new Option(label,v))
  manage.onchange=title.oninput=()=>result.replaceChildren()
  const devices=put(box,'div')
  async function audit(){
   const data=await localAction('devices',{audit:true})
   devices.replaceChildren()
   put(devices,'p','Tailscale '+data.status.version+' · '+data.status.message)
   for(const d of data.devices){
    const row=put(devices,'article')
    put(row,'b',(d.label||'기존 기기')+' · '+({view:'조회',work:'업무',manage:'관리',legacy:'기존 권한'}[d.role]))
    put(row,'small','최근 접속 · '+(d.last?new Date(d.last).toLocaleString():'기록 없음'))
    activityButton(row,'이 기기 해제',async()=>{
     if(await inlineCheck((d.label||'이 기기')+' 연결을 해제할까요?'))try{await localAction('revoke',{id:d.id});await audit()}catch(e){err(e)}
    })
   }
  }
  activityButton(box,'연결 상태 새로고침',()=>audit().catch(err));audit().catch(err)
  const btn=put(box,'button','연결 QR 만들기','primary full'),result=put(box,'div','')
  btn.onclick=async()=>{
   btn.disabled=manage.disabled=true;result.textContent='연결 확인 중…'
   try{
    const {rows,link}=await localAction('pair',{role:manage.value,label:title.value})
    result.replaceChildren()
    const c=put(result,'canvas',''),n=rows.length
    c.width=c.height=(n+8)*6;c.style.cssText='width:min(100%,290px);display:block;margin:auto'
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black'
    rows.forEach((row,y)=>[...row].forEach((b,x)=>{if(b==='1')g.fillRect((x+4)*6,(y+4)*6,6,6)}))
    put(result,'p','5분 안에 카메라로 한 번만 스캔하세요. 다음 기기에는 새 QR을 만들어 주세요.')
    put(result,'button','링크 복사','option').onclick=async()=>{try{await navigator.clipboard.writeText(link)}catch{err(Error('QR을 스캔하세요.'))}}
   }catch(e){result.textContent=e.message}finally{btn.disabled=manage.disabled=false}
  }
  put(box,'button','연결된 기기 모두 해제','option').onclick=async()=>{try{if(!await inlineCheck('모든 기기의 접속을 해제할까요?'))return;await localAction('revoke');await audit();result.textContent='해제했어요.'}catch(e){err(e)}}
 }
 const health=put(panel,'details','')
 put(health,'summary','실행 상태 · 진단 기록')
 const result=put(health,'div','')
 async function checkHealth(check=false){
  result.textContent='확인 중…'
  try{
   const data=await localAction('health',{check})
   result.textContent=''
   put(result,'p','서버 실행 '+Math.floor(data.uptime/60)+'분 · 메모리 '+data.rss+' MiB · PC 직원 '+data.seats+'명')
   put(result,'small',data.platform+' · Node '+data.node)
   if(data.launcher)put(result,'small',data.launcher==='repaired'?'시작 파일 복구 완료 · 셋톡을 완전히 종료하고 바탕화면에서 다시 실행하세요.':data.launcher==='ready'?'셋톡 전용 실행 파일과 바로가기 확인 완료':data.launcher==='custom'?'설치 폴더 또는 바로가기가 기본 구성과 달라요. 공식 설치 파일로 다시 설치하세요.':'바로가기 변경 실패 · 기존 실행 방식을 유지해요.')
   for(const c of data.checks)put(result,'small',c.label+(c.ok?' · 정상':' · 확인 필요'))
   if(!data.saved)put(result,'p','진단 기록을 저장하지 못했어요.')
   if(!data.events.length)put(result,'small','기록된 문제가 없어요.')
   for(const e of data.events)put(result,'small',new Date(e.at).toLocaleString('ko-KR')+' · '+e.name+(e.count>1?' ('+e.count+'회)':''))
  }catch{result.textContent='원본 PC에서 상태를 확인하세요.'}
 }
 health.ontoggle=()=>{if(health.open)checkHealth()}
 put(health,'button','저장소 · 화면 파일 점검','option').onclick=()=>checkHealth(true)
 updatePanel(top)
}
async function quitSetTalk(){
 if(!await inlineCheck('창만 닫으면 셋톡이 백그라운드에서 계속 실행됩니다. 모든 사무실의 직원과 자동 업무를 중단하고 완전히 종료할까요?'))return
 try{
  if((await localAction('quit')).busy)throw Error('열려 있는 직원 브라우저를 먼저 종료하세요.')
  document.body.textContent='셋톡을 종료하고 있어요. 이 창을 닫아 주세요.'
  window.close()
 }catch(e){officeNotice('종료를 확인하지 못했어요. '+e.message)}
}

function profilePanel(){
 show('에이전트 사진 직접 받기','<div id="directPhotos"></div>')
 const box=$('directPhotos'),note=put(box,'p','연결 상태를 확인하고 있어요.')
 put(box,'p','기존 초대 링크에서 올린 사진을 실행 중인 이 PC에 저장합니다. 처음 연결할 때 Cloudflare 접속 도구를 자동으로 준비합니다.')
 const start=put(box,'button','PC 직접 연결 준비','primary full')
 const link=put(box,'a','공개 웹 계정에서 이 PC 연결 확인','option');link.hidden=true;link.target='_blank';link.rel='noopener noreferrer'
 const stop=put(box,'button','PC 직접 연결 해제','option');stop.hidden=true
 const paint=s=>{note.textContent=s.error||(s.connected?(s.online?'이 PC에 사진 직접 저장 연결됨':'PC 접속 준비 중'):s.error||'계정을 한 번 확인하면 기존 초대 링크에서 이 PC로 사진을 전달합니다.');stop.hidden=!s.connected}
 localAction('profiles',{op:'status'}).then(paint).catch(e=>note.textContent=e.message)
 start.onclick=async()=>{
  start.disabled=true;note.textContent='PC 접속 통로를 준비하고 있어요…'
  try{const r=await localAction('profiles',{op:'connect'});link.href=r.link;link.hidden=false;note.textContent='아래 계정 확인 창에서 이 PC 연결을 눌러 주세요.'}
  catch(e){note.textContent=e.message}finally{start.disabled=false}
 }
 stop.onclick=async()=>{try{paint(await localAction('profiles',{op:'disconnect'}));link.hidden=true}catch(e){note.textContent=e.message}}
 const timer=setInterval(()=>{if(!box.isConnected||!modal.open){clearInterval(timer);return}localAction('profiles',{op:'status'}).then(s=>{if(s.connected){paint(s);link.hidden=true;refresh()}}).catch(()=>{})},2000)
}

function mobilePanel(panel){
 const cloud=put(panel,'details','');cloud.dataset.deviceSection='mobile'
 put(cloud,'summary','노트북 · 모바일 동기화')
 const status=put(cloud,'p','상태 확인 중')
 const form=put(cloud,'form','')
 put(form,'p','이 노트북에서만 연결하세요. 직원 정보, 최근 대화, 검수 결과와 원고가 본인 Supabase에 저장됩니다. 원본 파일과 AI 로그인 정보는 이 PC에 남아요.')
 const email=put(form,'input','','packet');email.type='email';email.placeholder='이메일';email.required=true;email.autocomplete='username'
 const pass=put(form,'input','','packet');pass.type='password';pass.placeholder='셋톡 전용 비밀번호';pass.required=true;pass.autocomplete='current-password'
 const submit=put(form,'button','로그인하고 동기화','primary full')
 const signup=put(form,'button','처음이라면 계정 만들기','option');signup.type='button'
 const deploy=put(cloud,'button','모바일 주소 만들기','primary full');deploy.hidden=true
 const mobile=put(cloud,'button','모바일 업무 지시 · 결재 켜기','option');mobile.hidden=true
 mobile.onclick=async ()=>{
  const on=mobile.dataset.on==='1'
  if(await inlineCheck(on?'모바일 추가 사무실 대화와 결재를 끌까요? 전체 보고 조회는 유지됩니다.':'현재와 앞으로 추가되는 모든 사무실의 직원, 최근 대화, 전체 보고서를 본인 Supabase에 동기화합니다. 로그인한 기기에서 AI 업무 지시와 프로젝트 결재를 허용할까요? AI 사용량이 차감될 수 있어요.'))act(on?'mobile-off':'mobile-on')
 }
 const reports=put(cloud,'button','전체 업무 보고 동기화 켜기','option');reports.hidden=true
 reports.onclick=async ()=>{
  const on=reports.dataset.on==='1'
  if(await inlineCheck(on?'다음 정상 동기화 때 모바일 업무 지시·결재를 끄고 모바일 보고함에서 보고서를 지울까요? PC 기록은 유지됩니다.':'모든 사무실의 업무 보고 본문, 검토 기록과 팀 답변을 현재 연결된 본인 Supabase 계정에 저장할까요? 새 사무실도 포함돼요.'))act(on?'reports-off':'reports-on')
 }
 const extra=put(cloud,'details','');extra.hidden=true
 put(extra,'summary','선택 사항 · 인스타 이미지 공유')
 put(extra,'p','Cloudflare R2를 활성화한 계정에서만 사용하세요. 업로드된 카드 이미지가 비공개 버킷에 복사됩니다. 사용량에 따라 비용이 발생할 수 있어요.')
 const media=put(extra,'button','R2 연결 및 배포','option')
 async function publish(images){
  if(!await inlineCheck('Cloudflare에 로그인하여 모바일 웹 화면을 배포합니다. 로그인 화면은 공개되고 사무실 기록은 본인만 볼 수 있어요.'+(images?' 개인 R2 버킷에 카드 이미지도 저장합니다.':'')))return
  deploy.disabled=media.disabled=true
  status.textContent='Cloudflare 로그인 후 실행 창의 안내를 확인하세요.'
  try{await localAction('publish',{media:images});await act('status')}
  catch(e){status.textContent='배포를 완료하지 못했어요. PC 실행 창의 Cloudflare 안내를 확인하세요.'}
  finally{deploy.disabled=media.disabled=false}
 }
 deploy.onclick=()=>publish(false);media.onclick=()=>publish(true)
 const resume=put(cloud,'button','이 PC에서 동기화 재개','option');resume.hidden=true
 resume.onclick=async ()=>{if(await inlineCheck('다른 PC에서 셋톡을 종료했나요? 이 PC의 기록으로 모바일 표시 내용을 갱신합니다.'))act('resume')}
 const off=put(cloud,'button','이 노트북 연결 해제','option');off.hidden=true
 async function act(op){
  mobile.disabled=reports.disabled=submit.disabled=signup.disabled=true
  try{
   const v=await localAction('sync',op==='login'||op==='signup'?{op,email:email.value,password:pass.value}:{op})
   mobile.hidden=!v.connected;mobile.dataset.on=v.mobile?'1':'0'
   mobile.textContent=v.mobile?'모바일 업무 지시 · 결재 끄기':'모바일 업무 지시 · 결재 켜기'
   reports.hidden=!v.connected;reports.dataset.on=v.reports?'1':'0'
   reports.textContent=v.reports?'전체 업무 보고 동기화 끄기':'전체 업무 보고 동기화 켜기'
   resume.hidden=!v.connected||!v.paused
   deploy.hidden=!v.connected;deploy.textContent=v.url?'모바일 화면 업데이트':'모바일 주소 만들기';extra.hidden=!v.connected
   if(v.url&&!cloud.querySelector('a')){
    const a=put(cloud,'a',v.url);a.href=v.url;a.target='_blank';a.rel='noopener'
    put(cloud,'button','모바일 주소 복사','option').onclick=()=>navigator.clipboard.writeText(v.url)
   }
   form.hidden=!!v.connected||!!v.needsClear;off.hidden=!v.connected&&!v.needsClear;status.textContent=v.status
  }catch(e){status.textContent=e.message}
  finally{pass.value='';mobile.disabled=reports.disabled=submit.disabled=signup.disabled=false}
 }
 form.onsubmit=e=>{e.preventDefault();act('login')}
 signup.onclick=()=>{if(form.reportValidity())act('signup')}
 off.onclick=()=>act('off')
 act('status')
 return cloud
}

// Companion notices carry no task titles, employee data or model output.
let lastNotices
async function companionNotices(feed){
 const status=new Map([...(feed.desk?.jobs||[]).map(j=>[j.id,['확정','실행 완료','Instagram 게시 완료'].includes(j.closed)?'완료':j.closed||j.status])])
 if(feed.notice)status.set(feed.notice.id,feed.notice.status)
 const prior=lastNotices;lastNotices=status
 if(!prior||!isManagedDevice||localStorage.getItem('officeNotices')!=='on'||!('Notification'in window)||Notification.permission!=='granted')return
 for(const [id,value] of status){
  if(prior.get(id)===value||!['명령 승인 대기','결과 확인','승인 대기','완료','확정','반영 완료'].includes(value))continue
  const body=value==='명령 승인 대기'?'PC에서 검사 명령을 확인하세요.':['결과 확인','승인 대기'].includes(value)?'결재를 기다리는 업무가 있습니다.':'업무가 완료되었습니다.'
  if(navigator.serviceWorker?.controller){
   const registration=await navigator.serviceWorker.ready
   await registration.showNotification('셋톡',{body,tag:'settalk-'+value})
  }else new Notification('셋톡',{body})
 }
}
let noticeBusy=false
async function pushSetting(op,address){
 const r=await fetch('/local/push',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({op,address}),signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error('연결을 다시 확인하세요.')
 return r.json()
}
async function stopNotices(){
 localStorage.setItem('officeNotices','stopping')
 const results=await Promise.allSettled([
  pushSetting('disable'),
  (async()=>{if(window.caches)await caches.delete('settalk-push')})(),
  (async()=>{
   const reg=await navigator.serviceWorker?.getRegistration('/')
   const sub=await reg?.pushManager?.getSubscription()
   if(sub&&!await sub.unsubscribe())throw Error()
  })()
 ])
 if(results.some(r=>r.status==='rejected'))return false
 localStorage.removeItem('officeNotices')
 return true
}
async function toggleCompanion(){
 if(!isManagedDevice||noticeBusy)return
 noticeBusy=true
 try{
  if(localStorage.getItem('officeNotices')){
   return officeNotice(await stopNotices()?'기기 알림을 껐습니다.':'해지를 마치려면 연결 후 알림 끄기를 다시 누르세요.')
  }
  if(!navigator.serviceWorker||!window.PushManager||!window.Notification||!window.caches)
   return officeNotice('알림을 지원하는 브라우저를 사용하세요. iPhone·iPad에서는 홈 화면에 추가한 셋톡을 열어 주세요.')
  if(!await inlineCheck('이 기기에서 모든 사무실의 승인 대기와 완료 알림을 받을까요? PC가 켜져 있을 때 브라우저 푸시 서비스를 이용합니다. 잠금 화면에는 셋톡 확인 안내만 표시됩니다.','알림 허용'))return
  if(await Notification.requestPermission()!=='granted')return officeNotice('알림 권한이 필요합니다.')
  const {key}=await pushSetting('key')
  await navigator.serviceWorker.register('/notice-worker.js')
  const reg=await navigator.serviceWorker.ready
  const bytes=atob(key.replace(/-/g,'+').replace(/_/g,'/')+'=')
  const applicationServerKey=Uint8Array.from(bytes,c=>c.charCodeAt(0))
  const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey})
  try{
   await pushSetting('enable',sub.endpoint)
   await (await caches.open('settalk-push')).put('/enabled',new Response('1'))
   localStorage.setItem('officeNotices','push')
  }catch(e){await stopNotices();throw e}
  officeNotice('이 기기의 알림을 켰습니다.')
 }catch{officeNotice('관리 기기로 다시 연결한 뒤 알림 권한과 개인망을 확인하세요.')}
 finally{noticeBusy=false}
}

// One authenticated, office-scoped stream. Browser resumes always force a fresh read.
let officeOnline=false
function followOffice(){
 if(!isDesktopPC)return
 let current,retry,delay=1000
 async function connect(){
  if(current||document.hidden)return
  clearTimeout(retry)
  const controller=current=new AbortController()
  let timeout
  const reset=()=>{clearTimeout(timeout);timeout=setTimeout(()=>controller.abort(),35000)}
  try{
   reset()
   const response=await fetch('/local/changes',{method:'POST',body:'{}',signal:controller.signal})
   if(!response.ok||!response.headers.get('content-type')?.startsWith('text/event-stream'))throw Error()
   const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
   let buffer=''
   while(!controller.signal.aborted){
    const {value,done}=await reader.read()
    if(done)break
    reset();buffer+=value
    const records=buffer.split('\n\n');buffer=records.pop()
    if(records.some(item=>item.startsWith('data:'))){
     officeOnline=true;delay=1000;window.dispatchEvent(new Event('office-change'))
    }
   }
  }catch{}finally{
   clearTimeout(timeout);current=null;officeOnline=false
   if(!document.hidden){
    window.dispatchEvent(new Event('office-change'))
    retry=setTimeout(connect,delay);delay=Math.min(20000,delay*2)
   }
  }
 }
 document.addEventListener('visibilitychange',()=>document.hidden?current?.abort():connect())
 window.addEventListener('online',connect)
 window.addEventListener('pagehide',()=>current?.abort())
 window.addEventListener('pageshow',connect)
 connect()
}
