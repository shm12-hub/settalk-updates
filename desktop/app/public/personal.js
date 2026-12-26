const isDesktopPC=location.hostname==='127.0.0.1'
const isManagedDevice=!isDesktopPC&&new URLSearchParams(location.search).get('manage')==='1'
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
  pick.onchange=()=>{
   const target=pick.value
   pick.value=officeId||(devMode?'development':'main')
   if(($('msg')?.value?.trim()||['deskText','deskMust','deskCriteria'].some(id=>$(id)?.value?.trim())||modal.open)&&!confirm('입력 중인 내용은 저장되지 않아요. 사무실을 전환할까요?'))return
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
   else alert('연결 시간이 지났어요. PC에서 새 링크를 발급하세요.')
  }).catch(()=>alert('개인망 연결을 확인하세요.'))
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
  put(panel,'button','셋톡 완전히 종료','option').onclick=quitSetTalk
  put(panel,'p','기록은 이 PC에 저장돼요.')
  if(empty&&!state.development&&!state.devHistory?.length){
   const file=put(panel,'input','');file.type='file';file.accept='.json';file.hidden=true
   put(panel,'button','개발실 백업 가져오기','option').onclick=()=>file.click()
   file.onchange=async()=>{try{if(file.files[0]?.size>96000000)throw Error('파일 크기를 확인하세요.');if(file.files[0]){await localAction('import',JSON.parse(await file.files[0].text()));location.reload()}}catch(e){err(e)}finally{file.value=''}}
  }
  put(panel,'button',conversations.ownTitle(0)+'로 이동','option').onclick=()=>location.replace('/office.html')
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
  put(box,'p','QR을 만들면 개인망에서 셋톡 접속을 허용합니다. 스캔한 기기는 30일 동안 대표 권한으로 접속해요.')
  const label=put(box,'label',''),manage=put(label,'input','')
  manage.type='checkbox';label.append(' iPad 관리 허용 · 전체 사무실, 보고서, 업무지침, 자동화 실행 권한 포함')
  manage.onchange=()=>result.replaceChildren()
  const btn=put(box,'button','연결 QR 만들기','primary full'),result=put(box,'div','')
  btn.onclick=async()=>{
   btn.disabled=manage.disabled=true;result.textContent='연결 확인 중…'
   try{
    const {rows,link}=await localAction('pair',{manage:manage.checked})
    result.replaceChildren()
    const c=put(result,'canvas',''),n=rows.length
    c.width=c.height=(n+8)*6;c.style.cssText='width:min(100%,290px);display:block;margin:auto'
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black'
    rows.forEach((row,y)=>[...row].forEach((b,x)=>{if(b==='1')g.fillRect((x+4)*6,(y+4)*6,6,6)}))
    put(result,'p','5분 안에 카메라로 한 번만 스캔하세요. 다음 기기에는 새 QR을 만들어 주세요.')
    put(result,'button','링크 복사','option').onclick=async()=>{try{await navigator.clipboard.writeText(link)}catch{err(Error('QR을 스캔하세요.'))}}
   }catch(e){result.textContent=e.message}finally{btn.disabled=manage.disabled=false}
  }
  put(box,'button','연결된 기기 모두 해제','option').onclick=async()=>{try{await localAction('revoke');result.textContent='해제했어요.'}catch(e){err(e)}}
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
 put(panel,'button','셋톡 완전히 종료','option').onclick=quitSetTalk
}
async function quitSetTalk(){
 if(!confirm('창만 닫으면 셋톡이 백그라운드에서 계속 실행됩니다. 모든 사무실의 직원과 자동 업무를 중단하고 완전히 종료할까요?'))return
 try{
  await localAction('quit')
  document.body.textContent='셋톡을 종료하고 있어요. 이 창을 닫아 주세요.'
  window.close()
 }catch(e){alert('종료를 확인하지 못했어요. '+e.message)}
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
 const cloud=put(panel,'details','')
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
 mobile.onclick=()=>{
  const on=mobile.dataset.on==='1'
  if(confirm(on?'모바일 추가 사무실 대화와 결재를 끌까요? 전체 보고 조회는 유지됩니다.':'현재와 앞으로 추가되는 모든 사무실의 직원, 최근 대화, 전체 보고서를 본인 Supabase에 동기화합니다. 로그인한 기기에서 AI 업무 지시와 프로젝트 결재를 허용할까요? AI 사용량이 차감될 수 있어요.'))act(on?'mobile-off':'mobile-on')
 }
 const reports=put(cloud,'button','전체 업무 보고 동기화 켜기','option');reports.hidden=true
 reports.onclick=()=>{
  const on=reports.dataset.on==='1'
  if(confirm(on?'다음 정상 동기화 때 모바일 업무 지시·결재를 끄고 모바일 보고함에서 보고서를 지울까요? PC 기록은 유지됩니다.':'모든 사무실의 업무 보고 본문, 검토 기록과 팀 답변을 현재 연결된 본인 Supabase 계정에 저장할까요? 새 사무실도 포함돼요.'))act(on?'reports-off':'reports-on')
 }
 const extra=put(cloud,'details','');extra.hidden=true
 put(extra,'summary','선택 사항 · 인스타 이미지 공유')
 put(extra,'p','Cloudflare R2를 활성화한 계정에서만 사용하세요. 업로드된 카드 이미지가 비공개 버킷에 복사됩니다. 사용량에 따라 비용이 발생할 수 있어요.')
 const media=put(extra,'button','R2 연결 및 배포','option')
 async function publish(images){
  if(!confirm('Cloudflare에 로그인하여 모바일 웹 화면을 배포합니다. 로그인 화면은 공개되고 사무실 기록은 본인만 볼 수 있어요.'+(images?' 개인 R2 버킷에 카드 이미지도 저장합니다.':'')))return
  deploy.disabled=media.disabled=true
  status.textContent='Cloudflare 로그인 후 실행 창의 안내를 확인하세요.'
  try{await localAction('publish',{media:images});await act('status')}
  catch(e){status.textContent='배포를 완료하지 못했어요. PC 실행 창의 Cloudflare 안내를 확인하세요.'}
  finally{deploy.disabled=media.disabled=false}
 }
 deploy.onclick=()=>publish(false);media.onclick=()=>publish(true)
 const resume=put(cloud,'button','이 PC에서 동기화 재개','option');resume.hidden=true
 resume.onclick=()=>{if(confirm('다른 PC에서 셋톡을 종료했나요? 이 PC의 기록으로 모바일 표시 내용을 갱신합니다.'))act('resume')}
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
