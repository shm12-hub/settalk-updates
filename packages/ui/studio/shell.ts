type Session={slot:string,status:string,goal:string}
type Job={status:string,goal:string,root:string,branchInfo?:{branch:string},tasks?:Array<{candidate?:{branch:string}}>,pending?:unknown[],roomLog?:Array<{name:string,text:string}>,stream?:Array<{kind:string,text:string,at:number}>}
type Open=(seed:string,slot:string)=>void
const drafts=new Map<string,{goal:string,root:string}>()
let closeCurrent=()=>{}
function element<T extends keyof HTMLElementTagNameMap>(parent:HTMLElement,tag:T,text='',cls=''){
 const el=document.createElement(tag)
 el.textContent=text
 if(cls)el.className=cls
 parent.append(el)
 return el
}
export function mount(html:string,initial:string,open:Open){
 closeCurrent()
 const head=document.querySelector<HTMLElement>('body>header')!
 const main=document.querySelector<HTMLElement>('body>main')!
 const previous=main.inert
 const host=element(document.body,'section','','studio')
 host.id='projectStudio'
 host.setAttribute('aria-label','개발 작업실')
 host.innerHTML=html
 const node=(id:string)=>host.querySelector<HTMLElement>('#'+id)!
 const desk=node('desk'),goal=node('codeGoal') as HTMLTextAreaElement,root=node('rootPath') as HTMLInputElement
 const controller=new AbortController(),signal=controller.signal
 const size=new ResizeObserver(resize)
 function resize(){host.style.top=Math.max(0,head.getBoundingClientRect().bottom)+'px'}
 main.inert=true;resize();size.observe(head)
 let slot=initial
 const draftKey=()=>location.search+'|'+slot
 const draft=drafts.get(draftKey())
 if(draft){goal.value=draft.goal;root.value=draft.root}
 const leave=()=>{
  if(signal.aborted)return
  if(goal.value||root.value)drafts.set(draftKey(),{goal:goal.value,root:root.value})
  else drafts.delete(draftKey())
  controller.abort();size.disconnect();host.remove();main.inert=previous
  document.getElementById('studioNav')?.removeAttribute('aria-current')
  closeCurrent=()=>{}
 }
 closeCurrent=leave
 head.addEventListener('click',e=>{
  if((e.target as Element).closest('#home,#deskNav,#chatTab,#people,#toggleChat,#openBoard,#reportTab,#automationNav'))leave()
 },{capture:true,signal})
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]'))leave()
 },{signal})
 document.getElementById('studioNav')?.setAttribute('aria-current','page')
 const top=element(desk,'div','','studioTop')
 element(top,'strong','개발 작업실')
 const dock=element(top,'button','사옥과 함께 보기','option studioDock')
 dock.onclick=()=>{dock.textContent=host.classList.toggle('docked')?'넓게 보기':'사옥과 함께 보기'}
 const jump=(title:string,id:string)=>{
  const button=element(top,'button',title,'option')
  button.onclick=()=>{leave();document.getElementById(id)?.click()}
 }
 jump('사무실','home');jump('비서실','deskNav');jump('받은함','reportTab')
 const left=element(desk,'div','','studioRail')
 element(left,'h3','프로젝트')
 left.append(node('projectSession'))
 const sessions=element(left,'div','','studioSessions')
 const refs=element(left,'div','','studioRefs')
 const center=element(desk,'div','','studioCenter')
 center.append(node('projectTabs'),desk.querySelector('output')!,node('newWork'),node('runInfo'))
 const right=element(desk,'div','','studioSide')
 const decisions=element(right,'div','','studioDecisions')
 const heading=element(decisions,'h3','승인 요청')
 const terminal=element(right,'details','','studioConsole')
 const label=element(terminal,'summary','터미널')
 const log=element(terminal,'pre','검사 출력이 여기에 표시됩니다.')
 log.tabIndex=0
 const extras=element(left,'details','','studioExtras')
 element(extras,'summary','관리')
 extras.append(node('getDiagnostics'))
 const tools=element(right,'div','','studioTools')
 const connect=()=>{
  for(const child of Array.from(desk.children)){
   if(child.classList.contains('projectActions'))decisions.append(child)
   if(child.classList.contains('projectTools'))tools.append(child)
   if(child.tagName==='BUTTON')extras.append(child)
  }
 }
 function render(j:Job|null,list:Session[],current:string){
  slot=current
  if(j&&!root.value)root.value=j.root
  sessions.replaceChildren()
  for(const s of list){
   const b=element(sessions,'button','','studioSession')
   element(b,'small',s.status);element(b,'span',s.goal.slice(0,80))
   if(s.slot===slot)b.setAttribute('aria-current','true')
   b.onclick=()=>{if(slot!==s.slot)open('',s.slot)}
  }
  refs.replaceChildren()
  const branches=[j?.branchInfo?.branch,...(j?.tasks||[]).map(t=>t.candidate?.branch)].filter(Boolean)
  if(branches.length){
   element(refs,'h3','작업 브랜치')
   for(const name of branches)element(refs,'code',name)
  }
  const pending=j?.pending?.length||0
  heading.textContent=pending?'명령 승인 '+pending+'건':j?.status==='승인 대기'?'수정안 검토 대기':'실행 제어'
  decisions.hidden=!j||!['실행 중','승인 대기'].includes(j.status)
  if(j?.status==='승인 대기'){
   let review=decisions.querySelector('button.reviewJump') as HTMLButtonElement
   if(!review)review=element(decisions,'button','변경 내용 확인','option reviewJump')
   review.onclick=()=>node('projectTabs').querySelectorAll('button')[2]?.click()
  }else decisions.querySelector('.reviewJump')?.remove()
  const apply=node('runInfo').querySelector('[data-project-op="apply"]')
  decisions.querySelector('[data-project-op="apply"]')?.remove()
  if(apply)decisions.append(apply)
  const lines=j?.stream||[]
  const follow=log.scrollTop+log.clientHeight>=log.scrollHeight-20
  label.textContent='터미널'+(lines.length?' · '+lines.length:'')
  if(!terminal.dataset.seen&&lines.length){terminal.open=true;terminal.dataset.seen='1'}
  log.textContent=lines.map(l=>new Date(l.at).toLocaleTimeString('ko-KR')+'  '+l.kind+'  '+l.text).join('\n')||'검사 출력이 여기에 표시됩니다.'
  if(follow)log.scrollTop=log.scrollHeight
  if(j?.roomLog?.length){
   const timeline=element(node('runInfo'),'details','','studioMessages')
   element(timeline,'summary','팀 대화 · '+j.roomLog.length)
   for(const entry of j.roomLog.slice(-40)){
    element(timeline,'strong',entry.name)
    element(timeline,'p',entry.text)
   }
  }
 }
 return {connect,render,signal,submitted(){drafts.delete(draftKey());goal.value=''}}
}
