const isDesktopPC=location.hostname==='127.0.0.1'
const devMode=isDesktopPC&&new URLSearchParams(location.search).get('space')==='development'
function officePicker(){
 const h=$('title')
 if(!isDesktopPC){h.textContent=state.title;return}
 if(!h.querySelector('select')){
  h.style.cssText='position:relative;cursor:pointer;min-width:82px;white-space:nowrap'
  put(h,'span','')
  const pick=put(h,'select','')
  pick.setAttribute('aria-label','사무실 전환')
  pick.style.cssText='position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;margin:0'
  pick.add(new Option('수익 사무실','main'));pick.add(new Option('개발 사무실','development'))
  pick.value=devMode?'development':'main'
  pick.onchange=()=>{
   const target=pick.value
   pick.value=devMode?'development':'main'
   if(($('msg')?.value?.trim()||['deskText','deskMust','deskCriteria'].some(id=>$(id)?.value?.trim())||modal.open)&&!confirm('입력 중인 내용은 저장되지 않아요. 사무실을 전환할까요?'))return
   location.assign('/office.html'+(target==='development'?'?space=development':''))
  }
 }
 const opts=h.querySelector('select')?.options
 if(opts&&typeof conversations!=='undefined')for(let i=0;i<2;i++)opts[i].textContent=i===Number(devMode)&&state.title!=='우리 사무실'?state.title:conversations.ownTitle(i)
 h.firstChild.textContent=(!state.named&&!devMode&&state.title==='우리 사무실'?'수익 사무실':state.title)+' ▾'
 h.title='사무실 전환 · '+state.title
}
let pairing=Promise.resolve()
;(()=>{
 const pair=/^#pair=([a-f0-9]{64})$/.exec(location.hash)
 if(pair&&!isDesktopPC){
  history.replaceState(null,'',location.pathname)
  pairing=fetch('/local/pair',{method:'POST',headers:{'x-pair':pair[1]}}).then(r=>r.json()).then(v=>{
   if(v.ok)sessionStorage.removeItem("personal")
   else alert('연결 시간이 지났어요. PC에서 새 링크를 발급하세요.')
  }).catch(()=>alert('개인망 연결을 확인하세요.'))
 }
 const m=/^#local=([a-f0-9]{64})$/.exec(location.hash)
 if(m){sessionStorage.personal=m[1];history.replaceState(null,'',location.pathname)}
 const orig=window.fetch.bind(window)
 window.fetch=async(url,opts={})=>{
  await pairing
  if(typeof url==='string'&&/^\/(api|local)\//.test(url)){
   const headers=new Headers(opts.headers)
   if(devMode)headers.set('X-SetTalk-Space','development')
   if(sessionStorage.personal)headers.set('X-Office',sessionStorage.personal)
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
function personalPanel(){
 const empty=!state.team.length&&!state.log.length&&!state.pilot&&!state.history.length&&!state.cards.length&&!state.notes.length&&!state.reports?.length&&!state.huddle?.messages?.length&&!state.pending?.length

 show('개인용 셋톡','<div id="personal"></div>')
 const panel=$('personal')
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
  put(panel,'p','기록은 이 PC에 저장돼요.')
  if(empty&&!state.development&&!state.devHistory?.length){
   const file=put(panel,'input','');file.type='file';file.accept='.json';file.hidden=true
   put(panel,'button','개발실 백업 가져오기','option').onclick=()=>file.click()
   file.onchange=async()=>{try{if(file.files[0]?.size>96000000)throw Error('파일 크기를 확인하세요.');if(file.files[0]){await localAction('import',JSON.parse(await file.files[0].text()));location.reload()}}catch(e){err(e)}finally{file.value=''}}
  }
  put(panel,'button',conversations.ownTitle(0)+'로 이동','option').onclick=()=>location.assign('/office.html')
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
 const off=put(cloud,'button','이 노트북 연결 해제','option');off.hidden=true
 async function act(op){
  submit.disabled=signup.disabled=true
  try{
   const v=await localAction('sync',{op,email:email.value,password:pass.value})
   deploy.hidden=!v.connected;deploy.textContent=v.url?'모바일 화면 업데이트':'모바일 주소 만들기';extra.hidden=!v.connected
   if(v.url&&!cloud.querySelector('a')){
    const a=put(cloud,'a',v.url);a.href=v.url;a.target='_blank';a.rel='noopener'
    put(cloud,'button','모바일 주소 복사','option').onclick=()=>navigator.clipboard.writeText(v.url)
   }
   form.hidden=!!v.connected;off.hidden=!v.connected;status.textContent=v.status
   pass.value=''
  }catch(e){status.textContent=e.message}
  finally{submit.disabled=signup.disabled=false}
 }
 form.onsubmit=e=>{e.preventDefault();act('login')}
 signup.onclick=()=>{if(form.reportValidity())act('signup')}
 off.onclick=()=>act('off')
 act('status')
 const connect=put(panel,'button','선택 사항 · Tailscale로 전체 화면 연결','option')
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
  const btn=put(box,'button','연결 QR 만들기','primary full'),result=put(box,'div','')
  btn.onclick=async()=>{
   btn.disabled=true;result.textContent='연결 확인 중…'
   try{
    const {rows,link}=await localAction('pair')
    result.replaceChildren()
    const c=put(result,'canvas',''),n=rows.length
    c.width=c.height=(n+8)*6;c.style.cssText='width:min(100%,290px);display:block;margin:auto'
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,c.width,c.height);g.fillStyle='black'
    rows.forEach((row,y)=>[...row].forEach((b,x)=>{if(b==='1')g.fillRect((x+4)*6,(y+4)*6,6,6)}))
    put(result,'p','5분 안에 카메라로 한 번만 스캔하세요. 다음 기기에는 새 QR을 만들어 주세요.')
    put(result,'button','링크 복사','option').onclick=async()=>{try{await navigator.clipboard.writeText(link)}catch{err(Error('QR을 스캔하세요.'))}}
   }catch(e){result.textContent=e.message}finally{btn.disabled=false}
  }
  put(box,'button','연결된 기기 모두 해제','option').onclick=async()=>{try{await localAction('revoke');result.textContent='해제했어요.'}catch(e){err(e)}}
 }
 updatePanel(panel)
 put(panel,'button','셋톡 완전히 종료','option').onclick=async()=>{
  if(!confirm('PC에서 실행 중인 직원도 중단됩니다. 종료할까요?'))return
  await localAction('quit');document.body.textContent='셋톡을 종료했어요. 창을 닫아 주세요.';window.close()
 }
}
