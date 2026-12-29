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
  if(devMode){auto.textContent='코드 작업실';auto.title='프로젝트 파일 검토 및 수정';auto.onclick=()=>openProjectDesk()}
  else auto.onclick=showWorkAutomation
  const nav=$('home').parentElement
  nav.before($('deskNav'))
  $('deskNav').title='새 업무';$('deskNav').setAttribute('aria-label','새 업무')
  nav.append($('openBoard'),$('reportTab'),$('people'))
  $('openBoard').title='업무';$('openBoard').setAttribute('aria-label','업무')
  $('room').append(auto)
  auto.classList.add('missionShortcut','option')
  $('people').onclick=()=>{directory();staffTabs681(0)}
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
  const more=put($('actionBox'),'button','기능 검색','option')
  more.onclick=()=>{modal.close();menu(true)}
  const empty=put($('actionBox'),'p','검색 결과가 없어요.','searchEmpty')
  const visible=()=>items.filter(x=>!x.b.hidden)
  const results=put($('actionBox'),'section','','historyResults')
  let debounce,revision=0
  input.oninput=()=>{
   const seq=++revision
   clearTimeout(debounce);results.replaceChildren()
   if(isDesktopPC&&input.value.trim())debounce=setTimeout(async()=>{
    try{
     const {rows}=await localAction('search',{q:input.value})
     if(seq!==revision||!results.isConnected)return
     if(rows.length)empty.hidden=true
     for(const r of rows)put(results,'button',r.kind+' · '+r.title+' '+r.body.slice(0,80),'option').onclick=()=>{
      show(r.title,'<pre></pre>');modal.querySelector('pre').textContent=r.body
     }
    }catch{}
   },220)
   const q=input.value.trim().toLowerCase().replace(/\s/g,'')
   more.hidden=!!q||focus
   for(const {b,name,key} of items)b.hidden=q?!key.replace(/\s/g,'').includes(q):focus?!['비서실','업무 보드','반복 업무','직원 관리'].includes(name):!primary.has(name)
   empty.hidden=!!visible().length
  }
  if(!focus)input.hidden=true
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

;(()=>{
 if(!isDesktopPC)return
 const quick=put($('room'),'input','','quick660')
 quick.id='quickRequest'
 quick.placeholder='비서에게 요청할 내용 입력 후 Enter'
 quick.onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing)return
  const text=quick.value.trim()
  if(!text)return
  newWorkEntry()
  const input=$('deskText')||document.querySelector('#deskPane textarea:last-of-type')
  if(input&&!input.value){input.value=text;input.dispatchEvent(new Event('input'));quick.value=''}
 }
 const stream=put(document.body,'section','','stream660')
 stream.hidden=true
 const live=new Map()
 window.addEventListener('settalk-stream',e=>{
  const rows=e.detail
  stream.hidden=!rows.length
  for(const [key,node] of live)if(!rows.some(r=>r.id===key)){node.remove();live.delete(key)}
  for(const r of rows){
   let card=live.get(r.id)
   if(!card){
    card=put(stream,'article')
    live.set(r.id,card)
    const steps=put(card,'details','','streamSteps')
    put(steps,'summary');put(steps,'small');put(card,'p')
   }
   card.querySelector('summary').textContent=r.name+' · '+(r.steps.at(-1)||'응답 작성 중')
   card.querySelector('small').textContent=r.steps.join(' → ')
   card.querySelector('p').textContent=r.text.slice(-330)||'…'
  }
 })
 let timer,popup
 $('seats').addEventListener('mouseover',e=>{
  const seat=e.target.closest('.seat')
  if(!seat)return
  clearTimeout(timer)
  timer=setTimeout(()=>{
   const a=visibleTeam[seat.dataset.i]
   if(!a||!seat.isConnected||pointers.size)return
   popup?.remove()
   popup=put(document.body,'aside','','hover660')
   const r=seat.getBoundingClientRect(),member=jobFor(a)
   const card=member?.cardId&&state.cards.find(c=>c.id===member.cardId)
   const job=member?.chat?state.log.findLast(m=>m.chat?.target===a.id||m.broadcast?.some(b=>b.target===a.id)):card||(member&&state.job)
   const started=member?.started||job?.started||job?.at||job?.time||job?.createdAt
   popup.style.left=Math.max(0,Math.min(innerWidth-230,r.left))+'px'
   popup.style.top=Math.max(0,Math.min(innerHeight-150,r.bottom-3))+'px'
   put(popup,'strong',a.name+' · '+(a.config?.model||'기본'))
   put(popup,'p',duty(a)+(job?' · '+(member.chat?'채팅 답변':job.goal||job.title||job.text||'팀 업무'):'')+(Number(started)>0?' · '+Math.max(0,Math.floor((Date.now()-started)/60000))+'분':''))
   put(popup,'button','1:1 채팅').onclick=()=>{popup.remove();openChat(a.id)}
   if(job&&!member.chat)put(popup,'button','작업 보기').onclick=()=>{popup.remove();if(card)detail(card.id);else taskView(job)}
   popup.onmouseenter=()=>clearTimeout(timer);popup.onmouseleave=()=>popup.remove()
  },150)
 })
 $('seats').addEventListener('mouseout',()=>{clearTimeout(timer);timer=setTimeout(()=>popup?.remove(),180)})
 roomEl.addEventListener('pointerdown',()=>{clearTimeout(timer);popup?.remove()})
 const input=e=>e.target===msg||e.target.id==='codeGoal'
 async function picture(e){
  if(!input(e))return
  const files=Array.from((e.clipboardData||e.dataTransfer).files)
  if(!files.length)return
  e.preventDefault();e.stopImmediatePropagation()
  const field=e.target
  try{
   if(files.length>4||files.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>5242880))throw Error('PNG, JPEG, WebP만 장당 5MB까지 4장 가능합니다.')
   const owner=dm,before=field.value
   const local=a=>['ollama','studio'].includes(a.provider)
   const choices=team.filter(a=>(local(a)||['codex','claude','gemini-cli'].includes(a.provider))&&a.config?.model&&(!owner||field!==msg||a.id===owner))
   const model=choices.find(local)||choices[0]
   if(!model)throw Error('이미지를 지원하는 직원과 대화하거나 비전 모델을 연결하세요.')
   const external=!local(model)
   if(!await inlineCheck(model.name+' · '+model.provider+' · '+model.config.model+'\n이미지 '+files.length+'장을 '+(external?'외부 AI 서비스로 전송합니다. 사용량이 차감될 수 있습니다.':'이 PC에서 분석합니다.')+' 설명을 초안에 추가할까요?'))return
   if(!field.isConnected||field.value!==before||field===msg&&owner!==dm)return
   const images=await Promise.all(files.map(f=>new Promise((yes,no)=>{const r=new FileReader();r.onload=()=>yes(r.result);r.onerror=no;r.readAsDataURL(f)})))
   const v=await localAction('vision',{images,id:model.id,provider:model.provider,model:model.config.model,external,confirm:'vision'})
   if(!field.isConnected||field.value!==before||field===msg&&owner!==dm)throw Error('대화나 초안이 변경되어 추가하지 않았습니다.')
   const next=before+'\n[이미지 설명] '+v.text
   if(field.maxLength>0&&next.length>field.maxLength){
    show('이미지 설명 · 초안 한도 초과','<textarea readonly></textarea>');modal.querySelector('textarea').value=v.text;return
   }
   field.value=next;field.dispatchEvent(new Event('input'))
  }catch(error){err(error)}
 }
 for(const type of ['paste','drop'])document.addEventListener(type,picture,true)
 document.addEventListener('dragover',e=>{if(input(e))e.preventDefault()})
 let suggestions,seq=0
 document.addEventListener('input',async e=>{
  if(!input(e))return
  const field=e.target,id=++seq
  suggestions?.remove()
  const m=field.value.match(/(?:^|\s)([@/])([^\s]*)$/)
  if(!m)return
  try{
   const library=m[1]==='/'?(await localAction('secretary',{op:'view'})).skills:null
   const list=library?library.items.map(s=>[s.name,'/['+s.name.replaceAll(']','')+'#'+s.id.slice(0,8)+':'+library.revision+']']):
    [...team.map(a=>[a.name,'@'+a.name]),...JSON.parse(field.dataset.paths||'[]').map(n=>[n,'@'+n])]
   if(id!==seq)return
   suggestions=put(field.parentElement,'div','','suggest660')
   for(const [name,value] of list.filter(([n])=>n.includes(m[2])).slice(0,6)){
    const b=put(suggestions,'button',name);b.type='button'
    b.onclick=()=>{
     if(seq!==id||!field.value.endsWith(m[1]+m[2]))return
     const next=field.value.slice(0,-1-m[2].length)+value+' '
     if(field.maxLength>0&&next.length>field.maxLength)return err(Error('입력 한도를 초과합니다. 초안을 줄여 주세요.'))
     field.value=next;suggestions.remove();field.focus();field.dispatchEvent(new Event('input'))}
   }
  }catch{}
 })
})()
;(()=>{
 if(!isDesktopPC)return
 let controller
 async function watch(){
  if(controller||document.hidden)return
  controller=new AbortController()
  try{
   const r=await fetch('/local/chat-stream',{method:'POST',body:'{}',signal:controller.signal})
   if(!r.ok)return
   const reader=r.body.pipeThrough(new TextDecoderStream()).getReader()
   let buf=''
   while(true){
    const {value,done}=await reader.read()
    if(done)break
    const lines=(buf+value).split('\n\n');buf=lines.pop()
    for(const line of lines)if(line.startsWith('data: '))window.dispatchEvent(new CustomEvent('settalk-stream',{detail:JSON.parse(line.slice(6))}))
   }
  }catch{}finally{controller=null;window.dispatchEvent(new CustomEvent('settalk-stream',{detail:[]}));setTimeout(watch,5000)}
 }
 document.addEventListener('visibilitychange',()=>document.hidden?controller?.abort():watch())
 watch()
})()

function staffTabs681(tab){
 const bar=put(modal,'div','','hubTabs')
 modal.querySelector('h2')?.after(bar)
 const actions=[()=>{directory();staffTabs681(0)},()=>tools680(7,1),()=>{
  if(!devMode)return err(Error('개발 사무실에서 프로젝트를 선택하세요.'))
  modal.close();openProjectDesk()
 },()=>tools680()]
 for(const [i,name] of ['직원·모델','스킬','MCP 도구','자동화'].entries()){
  const b=put(bar,'button',name)
  b.setAttribute('aria-pressed',String(tab===i))
  b.onclick=()=>Promise.resolve(actions[i]()).catch(err)
 }
 if(tab===0)put(bar,'button','사용량·비용').onclick=()=>tools680(7,0).catch(err)
}
async function tools680(days=7,tab=3){
 const call=d=>localAction('tools680',d)
 const v=await call({op:'view',days})
 show(['직원별 사용량','업무 스킬','','자동화'][tab],'<div id="assistant680"></div>')
 staffTabs681(tab)
 const root=$('assistant680')
 const button=(p,text,fn)=>{
  const b=put(p,'button',text,'option')
  b.type='button'
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){err(e)}finally{b.disabled=false}}
 }
 const section=text=>{
  const part=put(root,'details')
  put(part,'summary',text)
  return part
 }
 const field=(p,label,value='',type='text')=>{
  const input=put(put(p,'label',label),'input')
  input.type=type;input.value=value;input.autocomplete='off'
  return input
 }
 async function change(d,question){
  if(question&&!await inlineCheck(question))return
  await call({...d,confirm:true})
  return tools680(days,tab)
 }
 if(tab===3){
 button(root,'예약과 동시 실행 설정',showWorkAutomation)

 if(v.canTray)button(root,v.tray?'트레이 아이콘 끄기':'Windows 트레이에 표시',()=>change({op:'tray',enabled:!v.tray}))
 put(root,'p','예약 '+(v.scheduled?'사용 중':'일시 정지')+' · 메신저와 감시 '+(v.paused?'일시 정지':v.kind||'설정 확인'))
 if(v.status)put(root,'p',v.status)
 if(v.kind||v.folder||v.repo)button(root,v.paused?'메신저·감시 재개':'메신저·감시 정지',()=>change({op:'pause'}))
 for(const item of v.queue){
  const row=put(root,'article')
  put(row,'p',item.goal)
  button(row,'AI에 맡기기',()=>change({op:'submit',key:item.key},item.goal+' · 최대 2회 호출할까요? 파일 원문은 포함되지 않습니다.'))
  button(row,'제외',()=>change({op:'dismiss',key:item.key}))
 }
 const watch=section('새 문서와 GitHub 소식')
 put(watch,'p','변경을 감지하면 검토 목록에 추가합니다. 빈칸으로 저장하면 감시가 해제됩니다.')
 const folder=field(watch,'로컬 폴더 경로',v.folder),repo=field(watch,'공개 저장소 (소유자/이름)',v.repo)
 button(watch,'모의 확인',async()=>{const r=await call({op:'dry',name:folder.value+'|'+repo.value});put(watch,'p',r.goal+' · '+r.key.slice(0,10))})
 button(watch,'감시 설정 저장',()=>change({op:'watch',repo:repo.value.trim(),folder:folder.value.trim()},'폴더 변경을 확인하고 입력한 저장소가 있으면 GitHub에 주기적으로 조회할까요?'))
 const bridge=section('메신저 연결 · Windows')
 const kind=put(bridge,'select')
 for(const name of ['telegram','discord','slack'])kind.add(new Option(name,name))
 const tg=put(bridge,'div'),chat=field(tg,'개인 채팅 번호'),commands=field(tg,'/task 지시를 검토 목록에 받기','','checkbox')
 const token=field(bridge,'봇 토큰 또는 웹훅 주소','','password')
 kind.onchange=()=>{tg.hidden=kind.value!=='telegram';token.value=''}
 put(bridge,'p','Telegram은 결재 버튼을 제공합니다. Discord와 Slack은 알림만 받습니다.')
 for(const [op,label] of [['test','연결 시험'],['connect','연결 저장']])button(bridge,label,async()=>{
  const d={op,kind:kind.value,chat:chat.value,token:token.value,url:token.value,commands:commands.checked}
  if(!await inlineCheck(op==='test'?'Telegram은 봇 정보를 조회하고 웹훅은 시험 알림을 전송합니다. 진행할까요?':'선택한 메신저에서 결재 알림을 받을까요? Telegram 개인 채팅에서는 승인과 반려도 가능합니다.'))return
  await call({...d,confirm:true})
  if(op==='test')put(bridge,'p','연결 시험 성공')
  else await tools680(days)
 })
 if(v.kind)button(bridge,'연결 해지',()=>change({op:'disconnect'},'저장한 연결 정보를 삭제할까요?'))
 return
 }
 if(tab===1){
 button(root,'스킬 선택·편집',async()=>secretaryUI.manage(await localAction('secretary',{op:'view'})))
 const skill=section('SKILL.md 가져오기·내보내기')
 const slug=field(skill,'프로필의 skills 아래 폴더 이름')
 button(skill,'가져오기',()=>change({op:'import',slug:slug.value},'내용을 확인한 파일만 가져오세요. 스킬에 추가할까요?'))
 const pick=put(skill,'select')
 for(const item of v.skills)pick.add(new Option(item.name,item.id))
 if(v.skills.length)button(skill,'새 파일로 내보내기',()=>change({op:'export',slug:slug.value,id:pick.value}))
 skill.open=true;return
 }
 const usage=section('직원별 사용량 · 최근 '+days+'일')
 usage.open=true
 button(usage,days===7?'30일 보기':'7일 보기',()=>tools680(days===7?30:7,0))
 const detail=put(usage,'details')
 put(detail,'summary','실행 기록 · 실패와 중단 포함')
 const report=await call({op:'benchmark',days})
 for(const x of report.rows||[]){
  const stateName={success:'완료',timeout:'시간 초과',running:'진행 중',unknown:'확인 필요',canceled:'취소',failed:'실패'}[x.state]
  const total=x.token_source==='unknown'?'토큰 미확인':(x.token_source==='provider'?'실측 ':'추정 ')+(x.input+x.output)+' 토큰'
  put(detail,'p',[x.model,stateName,x.calls+'회',total,x.requested?'재개 '+x.resumed+'/'+x.requested:''].filter(Boolean).join(' · '))
 }
 if(!report.rows?.length)put(detail,'p','아직 실행 기록이 없습니다.')
 if(!v.usage.length)put(usage,'p','이 기간에 집계된 호출이 없습니다.')
 for(const x of v.usage){
  const name=state?.team?.find(a=>a.id===x.staff_id)?.name||x.staff_id
  put(usage,'p',name+' · '+x.provider+' '+x.model+' · '+x.calls+'회 · 평균 '+x.ms+'ms · QA 첫 통과 '+(x.qa==null?'기록 없음':x.qa+'%'))
  put(usage,'small',(x.estimated?'추정':'실측')+' 토큰 · 입력 '+x.input+' / 출력 '+x.output)
  const rate=field(usage,'100만 토큰당 평균 단가 (원)','','number'),cost=put(usage,'output')
  rate.min='0';rate.oninput=()=>{cost.textContent=rate.value&&rate.valueAsNumber>=0?'예상 '+((x.input+x.output)*rate.valueAsNumber/1e6).toFixed(2)+'원':''}
 }
}
if(new URLSearchParams(location.search).has('inbox')){
 let count=0
 const timer=setInterval(()=>{if(state||++count>100){clearInterval(timer);if(state)$('reportTab').click()}},100)
}
function resultActions680(parent,id){
 const run=async type=>{
  const {text,digest}=await localAction('tools680',{op:'report',id})
  if(type==='Markdown'){
   const a=document.createElement('a')
   a.download='SetTalk-'+id+'.md';a.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}))
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }else if(type==='인쇄 · PDF'){
   const frame=put(parent,'iframe')
   frame.hidden=true
   const pre=put(frame.contentDocument.body,'pre',text)
   pre.style.whiteSpace='pre-wrap'
   frame.contentWindow.onafterprint=()=>frame.remove()
   frame.contentWindow.print()
  }else{
   show('GitHub PR 댓글 확인','<input placeholder="https://github.com/owner/repo/pull/123"><pre></pre><button>전송 확인</button>')
   modal.querySelector('pre').textContent=text
   const target=modal.querySelector('input'),send=modal.querySelector('pre + button')
   send.onclick=async()=>{
    const url=target.value.trim()
    if(!await inlineCheck(url+'에 표시된 보고서를 댓글로 공개할까요?'))return
    send.disabled=true
    try{await localAction('tools680',{op:'comment',id,url,digest,confirm:'publish-comment'});send.textContent='전송 완료'}catch(e){err(e)}
   }
  }
 }
 const part=put(parent,'details')
 put(part,'summary','확정 보고서 내보내기')
 for(const type of ['Markdown','인쇄 · PDF','GitHub PR 댓글'])put(part,'button',type,'option').onclick=()=>run(type).catch(err)
}
