const defaultLevels=devMode?['전체','기획','개발','운영','품질 검토','사장실','디자인','개발','비서실']:['전체','상품 조사','블로그','경영실','경영실','사장실','인스타그램','블로그','비서실']
const levels=[...defaultLevels]
const roomPalette=[4,8,1,2,6,3,7,9]
function studioOrder(){
 const rank=n=>{
  const name=levels[n].toLowerCase()
  return [/조사|리서치|분석/,/기획|전략|서비스/,/디자인|ux|ui/,/프론트|front|화면/,/백엔드|back|서버|개발/,/데이터|db|인프라|보안/,/검토|테스트|품질|qa/].findIndex(re=>re.test(name))
 }
 return workAreas.filter(n=>n!==8).sort((a,b)=>(rank(a)<0?9:rank(a))-(rank(b)<0?9:rank(b)))
}
function updateAreaNames(){
 const extra=Object.keys(state.areaNames||{}).map(Number).filter(n=>n>=10)
 workAreas.splice(5,Infinity,...extra)
 levels.length=9
 for(const n of extra)levelColors[n]=levelColors[roomPalette[workAreas.indexOf(n)%roomPalette.length]]
 for(const n of workAreas)levels[n]=state.areaNames?.[n]||defaultLevels[n]
 levels[3]=levels[4];levels[7]=levels[2]
 for(const plate of document.querySelectorAll('#zones [data-level]')){
  const n=Number(plate.dataset.level)
  if(plate.textContent!==mapLabel(n))labelArea(plate,n)
 }
}
function mapLabel(n){return n===8&&!state.areaNames?.[8]?'비서 데스크':levels[n]}
function labelArea(plate,n){
 plate.dataset.level=n
 plate.textContent=mapLabel(n)
 const action=n===8?'비서실 열기':n===4?(devMode?'품질 검토':'경영 브리핑'):'업무 보기'
 plate.title=levels[n]+' · '+action+(admin()?' · 우클릭으로 이름 변경':'')
 plate.oncontextmenu=e=>{
  if(!admin())return
  e.preventDefault();e.stopPropagation()
  editAreaNames(n)
 }
}
function editAreaNames(focus=0,back=false){
 if(!admin())return
 const version=state.areaVersion||0,room=state.officeCode
 show('팀(방) 추가 · 이름 변경','<form id="areaEditor"></form>')
 const form=$('areaEditor')
 put(form,'p',state.title+' · 이름을 바꿔도 직원 배치와 담당 업무는 유지돼요.')
 const fields=new Map()
 function addField(n){
  const row=put(form,'label','','areaRow')
  const dot=put(row,'i','')
  dot.style.background=levelColors[n]||'#316ab3'
  const label=defaultLevels[n]||'팀 '+(fields.size+1)
  put(row,'span',label)
  const input=put(row,'input','')
  input.id='areaName'+n;input.maxLength=16;input.required=true
  input.value=levels[n]||'';input.placeholder=label
  input.setAttribute('aria-label',label+' 구역 이름')
  fields.set(n,input)
 }
 for(const n of workAreas)addField(n)
 window.presetEditor?.(form,fields)
 const more=put(form,'button','＋ 팀(방) 추가','option')
 more.type='button';more.disabled=Math.max(...fields.keys())>=99
 more.onclick=()=>{
  const n=Math.max(9,...fields.keys())+1
  addField(n)
  const input=fields.get(n)
  const row=input.closest('label')
  more.before(row)
  const undo=put(row,'button','취소')
  undo.type='button'
  undo.onclick=()=>{row.remove();fields.delete(n);more.disabled=Math.max(...fields.keys())>=99}
  input.focus()
  more.disabled=n>=99
 }
 const actions=put(form,'div','','areaActions')
 const reset=put(actions,'button','기본 이름 복원')
 reset.type='button';reset.onclick=()=>{for(const [n,input] of fields)if(defaultLevels[n])input.value=defaultLevels[n]}
 const save=put(actions,'button','저장','primary')
 save.type='submit'
 form.onsubmit=async e=>{
  e.preventDefault()
  if(save.disabled)return
  const names={}
  for(const [n,input] of fields){
   const name=input.value.trim().normalize('NFC')
   if(!name){input.focus();return err(Error('구역 이름을 입력해 주세요.'))}
   if(name!==defaultLevels[n])names[n]=name
  }
  if(new Set([...fields.values()].map(x=>x.value.trim().normalize('NFC'))).size!==fields.size)return err(Error('팀 이름이 겹쳐요. 다른 이름을 입력하세요.'))
  const added=fields.size>workAreas.length
  save.disabled=true
  try{
   await boardPost({action:'area-names',names,version,expectedOffice:room})
   if(added){resetView();render()}
   if(form.isConnected&&modal.open){modal.close();if(back)staffHub()}
  }catch(ex){if(form.isConnected)err(ex)}
  finally{save.disabled=false}
 }
 if(focus===-1)more.click();else fields.get(focus||workAreas[0]).select()
}
const levelColors=['#3182f6','#178478','#316ab3','#ad6d3c','#4b6d97','#31455f','#a25683','#7258ae','#695093','#33756b']
let visibleTeam=[],projectFilter='',floorFilter=0,boardMode='list',boardStage=''
const stages={todo:'할 일',doing:'진행 중',review:'검토 요청',approve:'대표 승인',done:'완료'}
const chief={id:'me',name:'대표',role:'사장실',kind:'chief',pic:6,level:5}
function locate(){resetView();render()}
function levelsView(){
 updateAreaNames()
 visibleTeam=state.off?[chief]:[...team.filter(a=>a.kind==='guest'||a.kind==='demo'),...apiSeats,...instantSeats(),chief].filter(a=>a===chief||workAreas.includes(a.level===3?4:a.level===7?2:a.level))
 const bar=$('levels')
 if(!bar.childElementCount){
  $('add').before(bar)
  put(bar,'button','협업실','projectLink').onclick=()=>window.openHuddle()

 }
 const p=state.pilot,active=p&&!p.archived,done=active?p.steps.filter(t=>t.status==='완료').length:0
 bar.firstChild.textContent=state.off?'출근하기':!active?'협업실 열기':p.posted?'게시 완료':p.approved?'게시 대기':done===6?'최종 승인':p.steps.some(t=>t.status==='확인 필요')?'확인 필요':'협업실 '+done+'/6'
 if(active&&!state.off&&p.flow){
  if(Object.values(p.flow).some(j=>j?.status==='확인 필요'))bar.firstChild.textContent='확인 필요'
  else if(p.flow.options&&!p.flow.selected)bar.firstChild.textContent='소재 선택'
  else if(p.flow.ideas&&!p.flow.selected)bar.firstChild.textContent='소재 조사 중'
  else if(p.posted&&p.flow.summary?.text)bar.firstChild.textContent='성과 보고'
 }
 bar.firstChild.title=active?p.title:'프로젝트와 직원 간 대화'
 if(devMode&&!state.off){
  const task=state.development
  bar.firstChild.textContent=!task?'팀 협업':task.status==='진행 중'?task.steps[task.index].label+(task.lead||task.index>=4?' 중':' '+(task.index+1)+'/4'):task.status
  bar.firstChild.title='개발 업무와 직원 간 대화'
 }
 const n=state.cards.filter(c=>c.stage==='approve').length
 $('openBoard').dataset.total=n||''
 $('openBoard').title=n?'결재 대기 '+n+'건':'업무'
 if(modal.open&&$('columns')&&$('columns').dataset.rev!==String(state.rev))showColumns()
}
function moveFloor(){staffHub()}
const byId=id=>team.find(a=>a.id===id)
const personName=id=>byId(id)?.name||'미배정'
const boardPost=async data=>{await api('board',data);await refresh()}
const boardCards=()=>state.cards.filter(c=>(!projectFilter||c.project===projectFilter)&&(!floorFilter||c.level===floorFilter)&&(boardMode!=='approval'||c.stage==='approve')).sort((a,b)=>Number(b.priority)-Number(a.priority)||b.at-a.at)
function openBoard(f=0,mode='list'){floorFilter=f===5?0:f;projectFilter='';boardStage='';boardMode=f===5?'approval':mode;boardHome()}
function boardHome(){
 show(esc(state.title)+(floorFilter?' / '+esc(levels[floorFilter]):'')+' · '+({notes:'자료실',brief:'브리핑',approval:'결재할 일',list:'업무'})[boardMode],'<div id="board"><div id="boardBar"></div><div id="columns"></div></div>')
 const bar=$('boardBar')
 const area=put(bar,'select','');area.setAttribute('aria-label','팀 범위')
 area.add(new Option('이 사무실 전체','0'))
 for(const n of workAreas)area.add(new Option(levels[n],n))
 area.value=String(floorFilter)
 area.onchange=()=>{floorFilter=+area.value;boardStage='';boardHome()}
 const projects=put(bar,'select','');projects.setAttribute('aria-label','프로젝트 선택')
 projects.add(new Option('전체 프로젝트',''))
 for(const p of new Set([...state.cards,...state.notes].map(c=>c.project)))projects.add(new Option(p,p))
 projects.value=projectFilter
 projects.onchange=()=>{projectFilter=projects.value;showColumns()}
 for(const [txt,mode] of [['업무 목록','list'],['브리핑','brief'],['자료실','notes'],['결재할 일','approval']]){
  const b=put(bar,'button',txt,mode===boardMode?'sel':'')
  b.setAttribute('aria-pressed',String(mode===boardMode))
  b.onclick=()=>{boardMode=mode;boardHome()}
 }
 if(isDesktopPC&&canManage)put(bar,'button','실시간 진행','option').onclick=()=>liveWork()
 if(canManage&&boardMode!=='notes')put(bar,'button','확인 필요','option').onclick=()=>openDeskSetting('attention')

 if(canManage)put(bar,'button',boardMode==='notes'?'+ 문서':'+ 새 업무','primary').onclick=()=>boardMode==='notes'?composeCard(true):newWorkEntry(true)
 showColumns()
}
function showColumns(){
 const root=$('columns');root.dataset.rev=state.rev;root.replaceChildren()
 const cards=boardCards()
 root.className=boardMode
 if(boardMode==='brief'){
  const pending=cards.filter(c=>c.stage!=='done')
  put(root,'h3','진행할 업무 '+pending.length+'건 · 대표 승인 '+cards.filter(c=>c.stage==='approve').length+'건')
  if(!floorFilter&&!projectFilter)put(root,'p','이 사무실 · 업무함 접속 '+team.filter(connected).length+'명 · 미답변 '+state.waiting.length+'건')
  if(!floorFilter&&!projectFilter&&state.job)put(root,'p','최근 팀 협업 · '+state.job.goal+' — '+state.job.phase)
  if(!pending.length)put(root,'p','남은 보드 업무가 없습니다.')
  for(const c of pending)put(root,'button',(c.priority?'긴급 · ':'')+c.project+' / '+c.text.slice(0,55)+' · '+(c.stage==='approve'?'대표':personName(c.assignee))+' · '+(c.run?.status||stages[c.stage]),'briefLine').onclick=()=>detail(c.id)
  return
 }
 if(boardMode==='notes'){
  put(root,'p','같은 프로젝트의 업무를 맡은 팀원에게만 공유합니다. 승인한 결과는 해당 프로젝트의 완료 열에서 다시 볼 수 있습니다.')
  const related=floorFilter?new Set(boardCards().map(c=>c.project)):null
  for(const n of state.notes.filter(n=>(!projectFilter||n.project===projectFilter)&&(!related||related.has(n.project)))){
   const row=put(root,'div','','memo')
   put(row,'b',n.project);put(row,'p',n.text)
   put(row,'button','삭제').onclick=async()=>{if(await inlineCheck('공유 문서를 삭제할까요?'))try{await boardPost({action:'forget',id:n.id})}catch(e){err(e)}}
  }
  return
 }
 if(!cards.length){put(root,'p',boardMode==='approval'?'결재할 일이 없어요.':'이 범위에 업무가 없어요.','boardEmpty');return}
 const available=boardMode==='approval'?['approve']:Object.keys(stages)
 if(boardMode==='list'){
  if(!available.includes(boardStage))boardStage=cards[0].stage
  const tabs=put(root,'div','','boardStages');tabs.setAttribute('aria-label','업무 단계')
  for(const stage of available){
   const tab=put(tabs,'button',stages[stage]+' '+cards.filter(c=>c.stage===stage).length)
   tab.setAttribute('aria-pressed',String(boardStage===stage));tab.dataset.stage=stage
   tab.onclick=()=>{boardStage=stage;showColumns();$('columns').querySelector('.boardStages [aria-pressed=true]')?.focus()}
  }
 }
 for(const stage of available){
  const label=stages[stage]
  const list=cards.filter(c=>c.stage===stage),col=put(root,'div','','lane')
  col.dataset.selected=String(stage===boardStage)
  put(col,'b',label+'  '+list.length)
  if(!list.length)put(col,'small',stage==='todo'?'새 업무를 추가하세요.':'아직 없습니다.')
  for(const c of list){
   const tile=put(col,'button','','tile');tile.dataset.card=c.id
   put(tile,'small',(c.priority?'긴급 · ':'')+c.project)
   put(tile,'strong',c.text.slice(0,80));put(tile,'small',levels[c.level]+' · '+personName(c.assignee))
   if(c.run)put(tile,'small',c.run.status+' · '+(c.run.reason||c.run.next))
   tile.onclick=()=>detail(c.id)
  }
 }
}
function newWorkEntry(fromBoard=false){
 if(!state||!canManage)return
 if(fromBoard)return composeCard(false)
 if(modal.open)modal.close()
 secretaryUI.select('compose')
 conversations.enter('secretary')
 $('deskText')?.focus()
}
function composeCard(note,source=null){
 show(note?'공유 문서 추가':'할 일로 저장','<form id="createCard"><label>프로젝트<input id="projectName" required maxlength="40" list="projects" placeholder="기존 이름 선택 또는 새 이름 입력"></label><datalist id="projects"></datalist><label>내용<textarea id="cardText" required rows="4"></textarea></label><div id="routeCard"></div><button class="primary full">저장</button></form><button id="returnBoard">목록</button>')
 const draft=source?.value||''
 if(!note){
  $('cardText').value=draft
  $('projectName').required=false
  $('projectName').placeholder='미입력 시 일반 업무'
  const form=$('createCard')
  form.prepend($('cardText').parentElement)
  form.querySelector('button').textContent='할 일로 저장'
  const more=put(form,'button','저장 후 AI 실행 검토','option full')
  more.type='submit';more.value='prepare'
  const hint=document.createElement('small')
  hint.textContent=state.title+' · 저장만으로 AI가 실행되지 않습니다.'
  form.before(hint)
 }

 $('returnBoard').onclick=boardHome
 $('projectName').value=source?'':projectFilter
 for(const p of new Set([...state.cards,...state.notes].map(c=>c.project)))put($('projects'),'option',p).value=p
 $('cardText').maxLength=note?2000:1500
 const route=$('routeCard')
 if(!note){
  route.innerHTML='<label>업무 분류 부서<select id="targetFloor"></select></label><label>담당자<select id="assignee"></select></label><label>제출 후 검토자<select id="reviewer"></select></label><label class="urgent"><input type="checkbox" id="priority"> 우선 처리</label><small>직접 지정은 모든 부서에서 가능합니다. 자동 배정은 해당 부서에서 미완료 업무가 가장 적은 팀원을 선택합니다. 팀원이 없으면 미배정으로 저장합니다. 저장만으로 AI가 실행되지 않습니다.</small>'
  const options=put(route,'details')
  const summary=put(options,'summary')
  const dept=$('targetFloor').parentElement
  for(const child of [...route.children])if(child!==options&&child!==dept)options.append(child)
  const describe=()=>summary.textContent='담당 · '+$('assignee').selectedOptions[0].text+' / '+($('reviewer').value?$('reviewer').selectedOptions[0].text:'대표 승인')+($('priority').checked?' · 우선':'')
  route.onchange=describe
  for(const n of workAreas)$('targetFloor').add(new Option(levels[n],n))
  $('targetFloor').value=!source&&workAreas.includes(floorFilter)?floorFilter:1
  const update=()=>{memberOptions($('assignee'),0);$('assignee').add(new Option('선택 팀에서 자동 배정','auto'),0);$('assignee').value='auto'}
  update();memberOptions($('reviewer'),0,'바로 대표 승인 요청');describe()
 }
 const requestId=crypto.randomUUID()
 $('createCard').onsubmit=async e=>{
  e.preventDefault()
  const project=$('projectName').value.trim()||(note?'':'일반 업무')
  const prepare=e.submitter?.value==='prepare'
  const button=e.currentTarget.querySelector('button')
  if(button.disabled)return
  button.disabled=true
  try{await boardPost({action:note?'note':'new',project,text:$('cardText').value,...(note?{}:{requestId,level:+$('targetFloor').value,assignee:$('assignee').value,reviewer:$('reviewer').value,priority:$('priority').checked})})
   projectFilter=project;if(!note)floorFilter=+$('targetFloor').value;boardStage='todo';boardMode=note?'notes':'list'
   if(source&&source.value===draft&&e.target.querySelector('#cardText').value===draft)source.value=''
   const created=prepare&&state.cards.find(x=>x.id===requestId)
   if(created)detail(created.id);else boardHome()
  }catch(e){err(e);button.disabled=false}
 }
}
function memberOptions(el,n,label='미배정'){
 el.replaceChildren();el.add(new Option(label,''))
 for(const a of team.filter(a=>a.worker&&(connected(a)||el.id==='defaultLeader'&&a.id===state.leader)&&(!n||n===a.level)))el.add(new Option(a.name+' · '+levels[a.level]+' · '+a.role,a.id))
}
function detail(id,back=boardHome){
 const c=state.cards.find(c=>c.id===id);if(!c)return back()
 show(esc(c.project),'<div id="cardDetail"></div>')
 const root=$('cardDetail')
 root.dataset.version=c.version
 root.sync=()=>{if((c.run||state.cards.find(x=>x.id===id)?.run)&&!root.inert&&state.cards.find(x=>x.id===id)?.version!==c.version)detail(id,back)}
 put(root,'small',state.title+' / '+levels[c.level]+' / '+c.project)
 put(root,'b',(c.run?.status||stages[c.stage])+' · '+(byId(c.assignee)?.name||c.run?.person||'미배정'))
 cardBody(root,c,state.notes)
 if(c.ledger&&window.openMiniApps&&['volunteer','content','issue'].includes(c.ledger.app)){
  put(root,'button','최신 관리대장 열기 · 카드 기준 '+c.ledger.rev+'차','option').onclick=()=>openMiniApps(c.ledger.app)
 }
 if(c.browserEvents?.length){
  const history=put(root,'details','')
  put(history,'summary','브라우저 기록 '+c.browserEvents.length+'건')
  for(const e of c.browserEvents)put(history,'p',new Date(e.at).toLocaleString()+' · '+e.text)
 }
 const send=async(action,data={})=>{
  if(root.inert)return
  if(action==='approve'&&!await inlineCheck('이 결과를 승인해 업무를 완료할까요?'))return
  root.inert=true
  try{await boardPost({id,version:c.version,action,...data});back()}catch(e){err(e)}finally{root.inert=false}
 }
 const btn=(label,action,params=()=>({}))=>{put(root,'button',label,'option').onclick=()=>send(action,params())}
 const r=c.run
 const run=async(op,text,assignment={})=>{
  if(root.inert)return
  root.inert=true
  try{
   const data=await localAction('secretary',r?{op,id:r.id,index:0,rev:r.rev,...(op==='assign'?{person:text}:{text})}:{op,id,version:c.version,...assignment})
   conversations.updateDesk(data)
   await refresh()
   if(root.isConnected){if(op==='accept')back();else detail(id,back)}
  }catch(e){err(e)}finally{root.inert=false}
 }
 const choice=(title,op,message)=>{
  put(root,'button',title,'option').onclick=async ()=>{if(!message||await inlineCheck(message))run(op)}
 }
 if(r){
  put(root,'p',r.phase+' · AI 배정 '+r.used+'/'+r.cap+'회 · '+(r.review?'검토 '+personName(r.reviewer):'검토 생략'))
  if(r.reason)put(root,'p',r.reason,'deskWarn')
  if(r.closed==='취소'&&!c.result)put(root,'small','저장된 결과가 없습니다.')
  put(root,'strong',r.next)
  if(!r.closed&&canManage){
   if(isDesktopPC&&(r.reassign||r.retry&&['작성','검토'].includes(r.phase))){
    const review=c.stage==='review'
    const field=put(root,'label',review?'검토자 교체':'담당자 변경')
    const sel=put(field,'select','')
    sel.add(new Option('다른 직원 선택',''))
    for(const a of team.filter(a=>a.kind==='guest'&&![c.assignee,c.author,c.reviewer].includes(a.id)&&(!review||isPCStaff(a.provider))))sel.add(new Option(a.name+' · '+a.role,a.id))
    put(root,'button','선택한 직원에게 재배정','option').onclick=async ()=>{
     if(!sel.value)return sel.focus()
     if(await inlineCheck(sel.selectedOptions[0].text+'에게 현재 단계만 맡길까요? 이전 결과를 유지하며 AI 호출이 발생할 수 있습니다.'))run('assign',sel.value)
    }
   }
   if(r.retry)choice(r.phase+' 단계만 재시도','retry','기존 결과를 유지하고 실패한 단계만 다시 호출할까요? 필요하면 한도가 2회 늘어납니다.')
   if(r.paused)choice('일시 정지 해제','pause','남은 단계를 다시 진행할까요?')
   if(c.stage==='approve'&&!r.paused)choice('최종 승인','accept','결과를 승인하고 이 업무를 마칠까요? 외부로 전송하지 않습니다.')
   if(c.result&&(c.stage==='approve'||r.reason)&&!r.paused)put(root,'button','수정 요청','option').onclick=()=>{
    if(root.querySelector('.revision'))return root.querySelector('.revision textarea').focus()
    const form=put(root,'div','','revision'),field=put(form,'textarea')
    field.maxLength=700;field.placeholder='수정할 내용 (700자 이내)';field.focus()
    put(form,'button','취소','option').onclick=()=>form.remove()
    put(form,'button','작성자에게 다시 배정','primary').onclick=()=>{
     const text=field.value.trim();if(!text)return field.focus()
     form.remove();run('revise',text)
    }
   }
   choice('업무 취소','cancel','남은 단계를 취소할까요? 이미 전달된 요청은 끝날 수 있습니다. 자동으로 재개하지 않습니다.')
  }
  if(isDesktopPC){
   const log=put(root,'details','')
   put(log,'summary','배정과 응답 기록')
   log.ontoggle=async()=>{
    if(!log.open||log.dataset.loaded)return
    log.dataset.loaded='1'
    try{
     const {events}=await localAction('secretary',{op:'card-history',id:r.id})
     if(!events.length)put(log,'p','아직 응답 기록이 없습니다.')
     for(const e of events){put(log,'small',new Date(e.at).toLocaleString()+' · '+e.name+' · '+e.stage);put(log,'p',e.text)}
    }catch(e){delete log.dataset.loaded;err(e)}
   }
  }
  if(c.stage==='done'&&canManage)put(root,'button','보드에서 정리','option').onclick=async ()=>{if(await inlineCheck('카드를 보드와 받은함에서 제거할까요?'))send('delete')}
  put(root,'button','목록으로','full').onclick=back
  return
 }
 if(c.stage==='todo'&&!c.assignee&&!c.result&&isDesktopPC&&canManage){
  const start=put(root,'button','AI에 맡기기','primary full')
  const hint=put(root,'small','시작 전에 담당자를 확인할 수 있어요.')
  start.onclick=async()=>{
   if(start.disabled)return
   start.disabled=true
   try{
    const view=await localAction('secretary',{op:'view'})
    if(!root.isConnected)return
    const available=view.people[Number(devMode)].staff.filter(a=>a.online&&a.model&&isPCStaff(a.provider))
    const load=a=>state.cards.filter(x=>x.assignee===a.id&&x.stage!=='done').length
    available.sort((a,b)=>Number(a.busy)-Number(b.busy)||Number(byId(b.id)?.level===c.level)-Number(byId(a.id)?.level===c.level)||load(a)-load(b))
    const author=available.find(a=>a.id!==c.reviewer)
    const reviewer=available.find(a=>a.id!==author?.id&&(!c.reviewer||a.id===c.reviewer))
    if(!author||c.reviewer&&!reviewer){hint.textContent='연결된 직원이 부족해요. 설정에서 AI 연결 상태를 확인하세요.';return}
    if(await inlineCheck([state.title+' · '+c.project,'작성 '+author.name,reviewer?'검토 '+reviewer.name:'별도 검토 없이 대표에게 보고','AI를 최대 8회 호출합니다. 시작할까요?'].join('\n'))){
     await run('card-run',null,{autoAssign:author.id,autoReview:reviewer?.id||''})
    }
   }catch(e){err(e)}finally{start.disabled=false}
  }
 }
 if(c.stage==='todo'&&c.assignee&&!c.result&&isDesktopPC&&canManage){
  const summary='작성 '+personName(c.assignee)+' ('+byId(c.assignee)?.provider+')'+' · '+(c.reviewer?'검토 '+personName(c.reviewer):'검토 생략')
  put(root,'small',summary)
  if(c.reviewer&&!['codex','agy'].includes(byId(c.reviewer)?.provider))put(root,'p','AI 검토는 Codex 또는 Antigravity 직원을 선택하세요.')
  else choice('AI 배정 및 실행','card-run',state.title+' / '+levels[c.level]+' / '+c.project+'\n'+summary+'\n업무 내용을 보내고 최대 8회까지 실행할까요? 검토 반려 시 자동 수정될 수 있습니다. 외부 게시 없음.')
 }
 if(c.stage!=='done')put(root,'button',c.priority?'우선 처리 해제':'우선 처리','option').onclick=async()=>{
  try{
   await boardPost({id,version:c.version,action:'priority'})
   detail(id,back)
   const box=put($('cardDetail'),'div','우선순위를 변경했습니다. ','liveNow')
   activityButton(box,'실행 취소',async()=>{
    try{await boardPost({id,version:c.version+1,action:'priority'});detail(id,back)}catch(e){err(e)}
   })
   setTimeout(()=>box.remove(),6500)
  }catch(e){err(e)}
 }
 if(!['approve','done'].includes(c.stage)){
  const manual=put(root,'details');put(manual,'summary','담당자 직접 지정')
  const sel=put(root,'select','');sel.setAttribute('aria-label','담당자 변경');memberOptions(sel,0,'담당자 선택')
  btn('담당자 변경','assign',()=>({assignee:sel.value}))
  if(['todo','doing'].includes(c.stage)){
   const rev=put(root,'select','');rev.setAttribute('aria-label','검토자 변경')
   memberOptions(rev,0,'바로 대표 승인 요청');rev.value=c.reviewer||''
   btn('검토자 변경','reviewer',()=>({reviewer:rev.value}))
  }
  while(manual.nextSibling)manual.append(manual.nextSibling)
  if(c.assignee){
   const a=byId(c.assignee)
   if(a?.kind==='remote'||a?.provider==='codex'){
    put(root,'p','직접 처리할 때는 아래에서 진행 상황을 기록하세요.')
    put(root,'button','채팅에서 요청 작성','option').onclick=()=>{
     const text=cardPrompt(c,state.notes)
     openChat()
     msg.value='@'+(a.provider==='codex'?a.name:'기획')+' '+text.slice(0,1980)
     if(a.provider==='codex'){engineChoice='team';updateEngine()}
     msg.focus()
    }
   }else put(root,'p','팀원의 업무함에 배정했습니다. 아래에서 대신 등록할 수 있습니다.')
   actionForm(root,c,send,'대표가 대신 ')
  }
 }else if(c.stage==='approve')actionForm(root,c,send,'')
 else btn('완료 카드 삭제','delete')
 put(root,'button','목록으로','full').onclick=back
}

function briefCommand(text){
 if(['/보고','업무 현황','업무 현황 알려줘','진행 상황 알려줘','지금 어디까지 됐어?'].includes(text)){openBoard(0,'brief');return true}
 if(text==='/결재'){openBoard(5);return true}
 if(text==='/자료'){floorFilter=0;projectFilter='';boardMode='notes';boardHome();return true}
 return false
}
