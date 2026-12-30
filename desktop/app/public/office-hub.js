'use strict'
const officePresets=[
 ['개발','개발','디자인','기획','품질 검토'],
 ['마케팅','콘텐츠 제작','브랜드·카피','시장 조사','성과 분석'],
 ['기관 행정','명단 관리','활동 기록','실적 집계','서식 검수'],
 ['교육','수업 준비','자료 제작','학습 기록','평가'],
 ['1인 사업','상품 관리','홍보','고객 지원','정산']
]
function presetEditor(form,fields){
 const picker=put(form,'select')
 picker.id='officePreset';picker.setAttribute('aria-label','업무에 맞게 부서 구성')
 picker.add(new Option('직무별 구성 미리보기',''))
 officePresets.forEach(([name],i)=>picker.add(new Option(name,String(i))))
 const initial=[2,6,1,4].map(n=>fields.get(n).value)
 picker.onchange=()=>{
  const names=picker.value===''?initial:officePresets[+picker.value].slice(1)
  ;[2,6,1,4].forEach((n,i)=>fields.get(n).value=names[i])
 }
}
;(()=>{
 if(!isDesktopPC)return
 const panel=put(document.querySelector('main'),'aside','','officeSummary')
 panel.id='officeSummary'
 const head=put(panel,'div','','summaryHead')
 put(head,'strong','오늘의 업무')
 const close=put(head,'button','접기')
 const recent=put(panel,'div','','summaryItems')
 function line(label,action){
  const button=put(recent,'button','')
  put(button,'span',label)
  button.onclick=()=>{if(narrow.matches)drawer(false);action()}
  return put(button,'strong','')
 }
 const todo=line('남은 업무',()=>liveWork())
 const approval=line('내가 확인할 일',()=>openBoard(5))
 const last=line('최근 앱',()=>window.openMiniApps?.())
 last.parentElement.hidden=true
 const actions=put(panel,'div','','summaryActions')
 put(actions,'button','비서에게 요청','primary').onclick=()=>{if(narrow.matches)drawer(false);newWorkEntry()}
 put(actions,'button','부서 구성').onclick=()=>{if(narrow.matches)drawer(false);editAreaNames()}
 const key='settalk.summary.folded'
 const open=put(document.querySelector('.toolbar'),'button','업무 요약','option summaryToggle')
 open.type='button';open.setAttribute('aria-controls',panel.id)
 const narrow=matchMedia('(min-width: 960px) and (width < 1200px)')
 function indicate(){
  open.setAttribute('aria-expanded',String(narrow.matches?document.body.classList.contains('summaryDrawerOpen'):!document.body.classList.contains('summaryFolded')))
 }
 function drawer(show,restoreFocus=false){
  document.body.classList.toggle('summaryDrawerOpen',show)
  indicate()
  if(show)close.focus()
  else if(restoreFocus&&open.getClientRects().length)open.focus()
 }
 function toggle(fold){
  document.body.classList.toggle('summaryFolded',fold)
  try{localStorage.setItem(key,fold?'1':'0')}catch{}
  indicate()
  window.dispatchEvent(new Event('resize'))
 }
 close.onclick=()=>{if(narrow.matches)drawer(false,true);else{toggle(true);open.focus()}}
 open.onclick=()=>narrow.matches?drawer(!document.body.classList.contains('summaryDrawerOpen')):toggle(false)
 try{if(localStorage.getItem(key)==='1')document.body.classList.add('summaryFolded')}catch{}
 narrow.addEventListener('change',()=>drawer(false))
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&narrow.matches&&document.body.classList.contains('summaryDrawerOpen')&&!document.querySelector('dialog[open]')){
   drawer(false,true)
  }
 })
 indicate()
 window.refreshSummary=()=>{
  if(!state)return
  const cards=state.cards||[]
  todo.textContent=cards.filter(c=>['todo','doing','review'].includes(c.stage)).length+'건'
  approval.textContent='결재 대기 '+cards.filter(c=>c.stage==='approve').length+'건'
  last.parentElement.hidden=!window.openMiniApps
  last.textContent=window.lastMiniApp||'앱 보기'
 }
 window.refreshSummary()
})()
