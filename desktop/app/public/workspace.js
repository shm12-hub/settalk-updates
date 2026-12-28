// Keep the same commands reachable with keyboard, pointer and touch.
;(()=>{
 try{localStorage.lastOffice=officeId||String(Number(devMode))}catch{}
 Object.assign(paths,{
  close:'M12 3v9 M7 5a9 9 0 1 0 10 0',
  board:'M4 5h16v14H4z M9 5v14m6-14v14 M6 9h1m4 3h2m4-3h1',
  desk:'M4 7h16v13H4z M9 7V4h6v3 M4 12q8 4 16 0 M12 12v3',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
  update:'M20 9a8 8 0 1 0 0 6M20 4v5h-5',report:'M3 5h18v14H3z M3 6l9 7 9-7'
 })
 const tabs=['home','chatTab','people','openBoard']
 for(const [id,k,title] of [['chatTab','chat','채팅'],['openBoard','board','업무'],['deskNav','plus','새 업무']])$(id).innerHTML=icon(k)+title
 const desk=()=>{if(state)conversations.enter('secretary')}
 $('deskNav').onclick=()=>newWorkEntry()
 if(isDesktopPC){
  $('openBoard').onclick=()=>liveWork()
  const auto=put($('openBoard').parentElement,'button','자동화')
  auto.id=devMode?'studioNav':'automationNav'
  if(devMode){auto.textContent='개발 작업실';auto.onclick=()=>openProjectDesk()}
  else auto.onclick=showWorkAutomation
  $('deskNav').before(auto)
  $('people').title='직원·연결'
 }
 $('reportTab').append(document.createTextNode('받은함'))
 $('reportTab').setAttribute('aria-label','받은함');$('reportTab').title='받은함'
 $('officeMenu').innerHTML=icon('more')+'<span>더보기</span>'
 $('officeMenu').setAttribute('aria-label','더보기')
 const launch=put(document.querySelector('header'),'button','','findCommand')
 launch.innerHTML=icon('search')+'<span>빠른 실행</span><kbd>Ctrl K</kbd>'
 launch.title='빠른 실행 (Ctrl+K)';launch.setAttribute('aria-label','빠른 실행')
 $('toggleChat').before(launch)
 const navigation=$('home').parentElement
 let selectedTab='',lastWide=document.body.classList.contains('wide'),slide
 function positionTab(){
  if(!selectedTab)return
  const tab=$(selectedTab)
  navigation.style.setProperty('--pill-x',tab.offsetLeft+'px')
  navigation.style.setProperty('--pill-y',tab.offsetTop+'px')
  navigation.style.setProperty('--pill-width',tab.offsetWidth+'px')
  navigation.style.setProperty('--pill-height',tab.offsetHeight+'px')
 }
 const sizeObserver=new ResizeObserver(positionTab)
 sizeObserver.observe(navigation)
 for(const id of tabs)sizeObserver.observe($(id))
 window.syncNavigation=()=>{
  const side=innerWidth>820?!document.body.classList.contains('wide'):document.body.classList.contains('chatting')
  const current=$('taskWorkspace')?'openBoard':side?'chatTab':'home'
  const wide=document.body.classList.contains('wide')
  if(lastWide!==wide){
   lastWide=wide
   const offset=slide?parseFloat(getComputedStyle($('room')).translate)||0:0
   slide?.cancel()
   if(innerWidth>820&&officeMotion.enabled()){
    const shift=offset+Math.min(220,Math.max(164,innerWidth*.14))*(wide?-1:1)
    slide=$('room').animate([{translate:shift+'px 0'},{translate:'0 0'}],{duration:390,easing:'cubic-bezier(.22,1,.32,1)'})
   }
  }
  if(selectedTab===current)return
  selectedTab=current
  for(const id of tabs){
   const el=$(id)
   el.classList.toggle('active',current===id)
   if(current===id)el.setAttribute('aria-current','page')
   else el.removeAttribute('aria-current')
  }
  positionTab()
 }
 new MutationObserver(window.syncNavigation).observe(document.body,{attributes:true,attributeFilter:['class']})
 window.syncNavigation()
 function menu(focus=false){
  if(!state)return
  show(focus?'빠른 실행':'더보기','<div id="actionBox"><input type="search" aria-label="기능 또는 직원 검색" placeholder="기능 또는 직원 검색"><div id="menuList"></div></div>')
  const box=$('menuList'),input=box.previousElementSibling,items=[]
  const item=(name,k,fn,tags='',extra=false)=>{
   const b=put(box,'button','')
   b.innerHTML=icon(k)
   put(b,'span',name)
   b.onclick=fn
   items.push({b,name,key:(name+tags).toLowerCase(),extra})
   return b
  }
  const go=fn=>()=>{modal.close();fn()}
  if(isManagedDevice)item(localStorage.getItem('officeNotices')?'기기 알림 끄기':'기기 알림 켜기','report',go(toggleCompanion),' 업무 알림')
  if(!officeMotion.enabled())item('애니메이션 켜기','play',()=>{officeMotion.set('on');modal.close();officeMotion.enter($('room'),0,10)},' 동작 재생')
  if(isDesktopPC&&admin()){item('자동화 설정','clock',showWorkAutomation,' 병렬 동시 실행');item('업무 진행','board',()=>liveWork(),' 실시간 타임라인 검토');item('규칙과 기억','report',()=>rulesHub().catch(err),' 스킬 지침')}
  if(canManage)item('사내 업무지침 · 하네스','report',()=>secretaryUI.policy(),' 직원별 지침 공통 원칙 기준',true)
  item('직원 관리','users',directory,' 조직원 부서 배치',true)
  if(admin())item('팀(방) 추가 · 이름 변경','office',()=>editAreaNames(),' 부서 이름 변경 간판 수정')
  if(isDesktopPC)item('AI 연결 상태','link',showSubscriptions,' 로그인 연결 확인 출석체크 답장 테스트',true)
  if(admin())item('직원 추가','plus',()=>hireStaff(),' AI 연결 초대',true)
  item('비서실','desk',go(desk),' 업무 지시 반복',true)
  const deskView=key=>go(async()=>{
   desk()
   try{const data=await localAction('secretary',{op:'view'});if(!modal.open&&!$('deskPane').hidden)secretaryUI.configure(key,data)}
   catch(e){err(e)}
  })
  if(canManage)item('이번 요청 설정','settings',deskView('options'),' 배정 방식 스킬 검토 호출 합격 기준 필수 문구',true)
  if(canManage)item('직원별 자동화','clock',deskView('individual'),' 개별 자동화 오케스트레이션 예약')
  if(canManage&&isDesktopPC)item('반복 업무','clock',deskView('repeat'),' 반복 자동화 예약',true)
  if(isDesktopPC&&admin())item('직원 브라우저','link',()=>staffWindow(),' 검색 웹 세션 로그인')
  item('회의실','users',()=>conversations.listRooms('회의실'),' 안건 결론')
  item('라운지','chat',()=>conversations.listRooms('라운지'),' 자유 대화')
  item('업무 보드','board',()=>openBoard(),' 결재',true)
  if($('companyBtn')&&!$('companyBtn').hidden)item('출퇴근 · 회사 관리','clock',go(()=>$('companyBtn').click()),' 출근 퇴근')
  item('받은함','report',go(()=>$('reportTab').click()),' 업무 보고함 처리할 업무',true)
  if(!admin())item($('sound').title,'sound',go(()=>$('sound').click()))
  if(canManage)item('업무 현황','desk',go(async()=>{
   try{
    desk()
    const data=await localAction('secretary',{op:'view'})
    if(!modal.open&&!$('deskPane').hidden)secretaryUI.configure('list',data)
   }catch(e){err(e)}
  }),' 확인 필요 결재 진행 중',true)
  if(admin())item('설정','settings',()=>settings(),' 알림 사무실 이름 화면')
  if(isDesktopPC&&devMode&&!officeId)item('셋톡 유지보수','board',openMaintenance,' 자율 개발 오류 분석 자동 테스트 GitHub 브랜치')
  if(devMode)item('개발 프로젝트','board',()=>openHuddle(),' 프로젝트 검수 승인',true)
  if(canManage)item('업무 · AI 설정','settings',()=>settings('work'),' 반복 비서실장 자동화',true)
  if(isDesktopPC&&admin()){
   item('모바일 동기화','link',()=>settings('pc','mobile'),' 기기 연결 아이패드 태블릿')
   item('업데이트','update',()=>settings('pc','update'),' 버전 공식 채널 재시작')
   item('기기 설정 · 백업','settings',()=>settings('pc'),' PC 이전 진단 사진',true)
  }

  if(isDesktopPC)item('셋톡 완전히 종료','close',quitSetTalk,' 백그라운드 종료 끄기')
  item('전체 채팅','chat',go(()=>conversations.enter('')),' 팀 대화',true)
  item('새 채팅방','plus',go(()=>conversations.newRoom()),' 그룹',true)
  item('사무실','office',go(()=>$('home').click()),'',true)
  for(const a of team.filter(a=>a.kind==='guest'))item(a.name+' · 개인 채팅','chat',go(()=>openChat(a.id)),a.role,true)
  const primary=new Set(['애니메이션 켜기','회의실','라운지','직원 브라우저','설정','업데이트','모바일 동기화','자동화 설정'])
  if(isDesktopPC){
   primary.add('셋톡 완전히 종료')
   if(innerWidth>1100&&!devMode)primary.delete('자동화 설정')
   else primary.delete('모바일 동기화')
  }
  const more=put($('actionBox'),'button','전체 기능 보기','option')
  let expanded=false
  more.onclick=()=>{expanded=!expanded;more.textContent=expanded?'자주 쓰는 기능만 보기':'전체 기능 보기';input.oninput()}
  const empty=put($('actionBox'),'p','검색 결과가 없어요.','searchEmpty')
  const visible=()=>items.filter(x=>!x.b.hidden)
  input.oninput=()=>{
   const q=input.value.trim().toLowerCase().replace(/\s/g,'')
   more.hidden=!!q
   more.setAttribute('aria-expanded',String(expanded))
   for(const {b,name,key,extra} of items)b.hidden=q?!key.replace(/\s/g,'').includes(q):expanded?name.endsWith(' · 개인 채팅'):!primary.has(name)
   empty.hidden=!!visible().length
  }
  input.oninput()
  $('actionBox').onkeydown=e=>{
   if(e.isComposing)return
   const list=visible(),index=list.findIndex(x=>x.b===e.target)
   if(e.target===input&&e.key==='Enter'&&input.value.trim()&&list.length===1){e.preventDefault();list[0]?.b.click()}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    const next=list[index+(e.key==='ArrowDown'?1:-1)]
    if(next)next.b.focus();else input.focus()
   }
  }
  officeMotion.cascade(box,'button')
  if(focus)input.focus()
 }
 $('officeMenu').onclick=()=>menu()
 launch.onclick=()=>menu(true)
 document.addEventListener('keydown',e=>{
  if(!modal.open&&!e.isComposing&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();menu(true)}
 })
})()
;(()=>{
 const head=document.querySelector('body>header'),main=document.querySelector('body>main')
 const move=matchMedia('(min-width:821px)')
 const align=()=>{
  if(move.matches)head.querySelector('.brand').after($('title'),$('count'),$('officeTime'))
  else document.querySelector('.toolbar').prepend($('title'),$('count'),$('officeTime'))
 }
 align();move.addEventListener('change',align)
 for(const b of head.querySelectorAll('nav button')){
  const label=b.getAttribute('aria-label')||b.textContent.trim()||b.title
  if(!label)continue
  b.setAttribute('aria-label',label);b.dataset.tip=label
  if(!b.querySelector('svg'))b.insertAdjacentHTML('afterbegin',icon(b.id==='studioNav'?'desk':'clock'))
 }
 if($('companyBtn')){
  $('companyBtn').title='출퇴근 · 회사 관리'
  $('companyBtn').setAttribute('aria-label','출퇴근 · 회사 관리')
 }
 const split=put(main,'div','','splitter')
 split.tabIndex=0;split.setAttribute('role','separator');split.setAttribute('aria-label','채팅 폭')
 split.setAttribute('aria-orientation','vertical')
 let preferred
 const set=w=>{
  preferred=w
  const max=Math.min(760,Math.max(300,innerWidth-44-544))
  const value=Math.max(300,Math.min(max,w??Math.min(440,Math.round(innerWidth*.34))))
  document.body.style.setProperty('--dock',value+'px')
  split.setAttribute('aria-valuemax',max)
  split.setAttribute('aria-valuenow',value)
 }
 split.setAttribute('aria-valuemin',300)
 set()
 window.addEventListener('resize',()=>set(preferred))
 split.onpointerdown=e=>split.setPointerCapture(e.pointerId)
 split.onpointermove=e=>{if(split.hasPointerCapture(e.pointerId))set(main.getBoundingClientRect().right-e.clientX)}
 split.onkeydown=e=>{
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();set(+split.getAttribute('aria-valuenow')+(e.key==='ArrowLeft'?10:-10))}
 }
})()
