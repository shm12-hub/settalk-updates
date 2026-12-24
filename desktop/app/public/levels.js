const defaultLevels=devMode?['전체','기획','개발','운영','품질 검토','사장실','디자인','개발','비서실']:['전체','상품 조사','블로그','경영실','경영실','사장실','인스타그램','블로그','비서실']
const levels=[...defaultLevels]
let roomPage=0
const physicalRooms=[4,8,1,2,6,3,7,9]
const floorSize=physicalRooms.length
const pageRooms=()=>workAreas.slice(roomPage*floorSize,(roomPage+1)*floorSize)
const roomAt=n=>n===5?5:pageRooms()[physicalRooms.indexOf(n)]
function updateAreaNames(){
 const extra=Object.keys(state.areaNames||{}).map(Number).filter(n=>n>=10)
 workAreas.splice(5,Infinity,...extra)
 roomPage=Math.min(roomPage,Math.floor((workAreas.length-1)/floorSize))
 levels.length=9
 for(const n of extra)levelColors[n]=levelColors[physicalRooms[workAreas.indexOf(n)%floorSize]]
 for(const n of workAreas)levels[n]=state.areaNames?.[n]||defaultLevels[n]
 levels[3]=levels[4];levels[7]=levels[2]
 for(const plate of document.querySelectorAll('#zones [data-level]')){
  const n=Number(plate.dataset.level)
  if(plate.textContent!==levels[n])labelArea(plate,n)
 }
}
function labelArea(plate,n){
 plate.dataset.level=n
 plate.textContent=levels[n]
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
  const label=defaultLevels[n]||(Math.floor(fields.size/floorSize)+1)+'층 · 팀 '+(fields.size%floorSize+1)
  put(row,'span',label)
  const input=put(row,'input','')
  input.id='areaName'+n;input.maxLength=16;input.required=true
  input.value=levels[n]||'';input.placeholder=label
  input.setAttribute('aria-label',label+' 구역 이름')
  fields.set(n,input)
 }
 for(const n of workAreas)addField(n)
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
   if(added){roomPage=Math.floor((fields.size-1)/floorSize);render()}
   if(form.isConnected&&modal.open){modal.close();if(back)staffHub()}
  }catch(ex){if(form.isConnected)err(ex)}
  finally{save.disabled=false}
 }
 if(focus===-1)more.click();else fields.get(focus||workAreas[0]).select()
}
const levelColors=['#3182f6','#178478','#316ab3','#ad6d3c','#4b6d97','#31455f','#a25683','#7258ae','#695093','#33756b']
let visibleTeam=[],projectFilter='',floorFilter=0,boardMode='list'
const stages={todo:'할 일',doing:'진행 중',review:'검토 요청',approve:'대표 승인',done:'완료'}
const chief={id:'me',name:'대표',role:'사장실',kind:'chief',pic:6,level:5}
function locate(){resetView();render()}
function levelsView(){
 updateAreaNames()
 visibleTeam=state.off?[chief]:[...team.filter(a=>a.kind==='guest'||a.kind==='demo'),...apiSeats,...instantSeats(),chief].filter(a=>a===chief||pageRooms().includes(a.level===3?4:a.level===7?2:a.level))
 const bar=$('levels')
 if(!bar.childElementCount){
  $('floorActions').before(bar)
  put(bar,'button','협업실','projectLink').onclick=()=>window.openHuddle()
  if(devMode)put(bar,'button','프로젝트 코드','codeLink').onclick=()=>openProjectDesk()
 }
 let pages=$('roomPages')
 if(!pages){
  pages=put(bar,'select','');pages.id='roomPages';pages.setAttribute('aria-label','층 전환')
  pages.style.cssText='width:auto;max-width:110px;min-width:58px;margin:0;padding:5px;border-radius:12px'
  pages.onchange=()=>{roomPage=+pages.value;resetView();render()}
 }
 pages.hidden=workAreas.length<=floorSize
 if(pages.dataset.rev!==String(state.areaVersion||0)){
  pages.dataset.rev=String(state.areaVersion||0)
  pages.replaceChildren()
  for(let i=0;i<workAreas.length;i+=floorSize)pages.add(new Option((i/floorSize+1)+'층 · '+workAreas.slice(i,i+floorSize).map(n=>levels[n]).join(' / '),i/floorSize))
 }
 pages.value=String(roomPage)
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
  bar.firstChild.textContent=!task?'개발실 열기':task.status==='진행 중'?task.steps[task.index].label+(task.lead?' 중':' '+(task.index+1)+'/4'):task.status
  bar.firstChild.title='개발 업무와 직원 간 대화'
 }
 const n=state.cards.filter(c=>c.stage==='approve').length
 $('openBoard').dataset.total=n||''
 $('openBoard').title=n?'결재 대기 '+n+'건':'업무 보드'
 if(modal.open&&$('columns')&&$('columns').dataset.rev!==String(state.rev))showColumns()
}
function moveFloor(){staffHub()}
const byId=id=>team.find(a=>a.id===id)
const personName=id=>byId(id)?.name||'미배정'
const boardPost=async data=>{await api('board',data);await refresh()}
const boardCards=()=>state.cards.filter(c=>(!projectFilter||c.project===projectFilter)&&(!floorFilter||floorFilter===5&&c.stage==='approve'||c.level===floorFilter)).sort((a,b)=>Number(b.priority)-Number(a.priority)||b.at-a.at)
function openBoard(f=0){floorFilter=f===4?0:f;projectFilter='';boardMode=f===4?'brief':'list';boardHome()}
function boardHome(){
 show(boardMode==='notes'?'공유 자료실':boardMode==='brief'?esc(levels[4])+' · 업무 브리핑':floorFilter===5?'사장실 · 결재함':floorFilter?esc(levels[floorFilter])+' 업무':'전사 업무 보드','<div id="board"><div id="boardBar"></div><div id="columns"></div></div>')
 const bar=$('boardBar')
 const projects=put(bar,'select','');projects.setAttribute('aria-label','프로젝트 선택')
 projects.add(new Option('전체 프로젝트',''))
 for(const p of new Set([...state.cards,...state.notes].map(c=>c.project)))projects.add(new Option(p,p))
 projects.value=projectFilter
 projects.onchange=()=>{projectFilter=projects.value;showColumns()}
 for(const [txt,mode] of [['전체 업무','list'],['브리핑','brief'],['자료실','notes']]){
  const b=put(bar,'button',txt,mode===boardMode&&!floorFilter?'sel':'')
  b.onclick=()=>{floorFilter=0;boardMode=mode;boardHome()}
 }
 put(bar,'button','결재함',floorFilter===5?'sel':'').onclick=()=>openBoard(5)
 put(bar,'button',boardMode==='notes'?'+ 문서':'+ 업무','primary').onclick=()=>composeCard(boardMode==='notes')
 showColumns()
}
function showColumns(){
 const root=$('columns');root.dataset.rev=state.rev;root.replaceChildren()
 const cards=boardCards()
 root.className=boardMode
 if(boardMode==='brief'){
  const pending=cards.filter(c=>c.stage!=='done')
  put(root,'h3','진행할 업무 '+pending.length+'건 · 대표 승인 '+cards.filter(c=>c.stage==='approve').length+'건')
  put(root,'p','팀 채팅에서 /보고 · /결재 · /자료 명령으로 바로 열 수 있습니다. 업무함 접속 '+team.filter(connected).length+'명 · 미답변 '+state.waiting.length+'건')
  if(state.job)put(root,'p','최근 팀 협업 · '+state.job.goal+' — '+state.job.phase)
  if(!pending.length)put(root,'p','남은 보드 업무가 없습니다.')
  for(const c of pending)put(root,'button',(c.priority?'긴급 · ':'')+c.project+' / '+c.text.slice(0,55)+' · '+(c.stage==='approve'?'대표':personName(c.assignee))+' · '+stages[c.stage],'briefLine').onclick=()=>detail(c.id)
  return
 }
 if(boardMode==='notes'){
  put(root,'p','같은 프로젝트의 업무를 맡은 팀원에게만 공유합니다. 승인한 결과는 해당 프로젝트의 완료 열에서 다시 볼 수 있습니다.')
  for(const n of state.notes.filter(n=>!projectFilter||n.project===projectFilter)){
   const row=put(root,'div','','memo')
   put(row,'b',n.project);put(row,'p',n.text)
   put(row,'button','삭제').onclick=async()=>{if(confirm('공유 문서를 삭제할까요?'))try{await boardPost({action:'forget',id:n.id})}catch(e){err(e)}}
  }
  return
 }
 for(const [stage,label] of Object.entries(stages)){
  if(floorFilter===5&&stage!=='approve')continue
  const list=cards.filter(c=>c.stage===stage),col=put(root,'div','','lane')
  put(col,'b',label+'  '+list.length)
  if(!list.length)put(col,'small',stage==='todo'?'새 업무를 추가하세요.':'아직 없습니다.')
  for(const c of list){
   const tile=put(col,'button','','tile');tile.dataset.card=c.id
   put(tile,'small',(c.priority?'긴급 · ':'')+c.project)
   put(tile,'strong',c.text.slice(0,80));put(tile,'small',levels[c.level]+' · '+personName(c.assignee))
   tile.onclick=()=>detail(c.id)
  }
 }
}
function composeCard(note){
 show(note?'공유 문서 추가':'업무 추가','<form id="createCard"><label>프로젝트<input id="projectName" required maxlength="40" list="projects" placeholder="기존 이름 선택 또는 새 이름 입력"></label><datalist id="projects"></datalist><label>내용<textarea id="cardText" required rows="4"></textarea></label><div id="routeCard"></div><button class="primary full">저장</button></form><button id="returnBoard">목록</button>')
 $('returnBoard').onclick=boardHome
 $('projectName').value=projectFilter
 for(const p of new Set([...state.cards,...state.notes].map(c=>c.project)))put($('projects'),'option',p).value=p
 $('cardText').maxLength=note?2000:1500
 const route=$('routeCard')
 if(!note){
  route.innerHTML='<label>업무 분류 부서<select id="targetFloor"></select></label><label>담당자<select id="assignee"></select></label><label>제출 후 검토자<select id="reviewer"></select></label><label class="urgent"><input type="checkbox" id="priority"> 우선 처리</label><small>직접 지정은 모든 부서에서 가능합니다. 자동 배정은 해당 부서에서 미완료 업무가 가장 적은 팀원을 선택합니다. 팀원이 없으면 미배정으로 저장합니다. 보드의 클라우드 및 PC 연결 역할은 직접 전달이 필요합니다.</small>'
  for(const n of workAreas)$('targetFloor').add(new Option(levels[n],n))
  $('targetFloor').value=workAreas.includes(floorFilter)?floorFilter:1
  const update=()=>{memberOptions($('assignee'),0);$('assignee').add(new Option('자동 배정','auto'),0);$('assignee').value='auto'}
  update();memberOptions($('reviewer'),0,'바로 대표 승인 요청')
 }
 $('createCard').onsubmit=async e=>{
  e.preventDefault()
  const project=$('projectName').value.trim()
  const button=e.currentTarget.querySelector('button');button.disabled=true
  try{await boardPost({action:note?'note':'new',project,text:$('cardText').value,...(note?{}:{level:+$('targetFloor').value,assignee:$('assignee').value,reviewer:$('reviewer').value,priority:$('priority').checked})})
   projectFilter=project;floorFilter=0;boardMode=note?'notes':'list';boardHome()
  }catch(e){err(e);button.disabled=false}
 }
}
function memberOptions(el,n,label='미배정'){
 el.replaceChildren();el.add(new Option(label,''))
 for(const a of team.filter(a=>a.worker&&(connected(a)||el.id==='defaultLeader'&&a.id===state.leader)&&(!n||n===a.level)))el.add(new Option(a.name+' · '+levels[a.level]+' · '+a.role,a.id))
}
function detail(id){
 const c=state.cards.find(c=>c.id===id);if(!c)return boardHome()
 show(esc(c.project),'<div id="cardDetail"></div>')
 const root=$('cardDetail')
 put(root,'b',stages[c.stage]+' · '+personName(c.assignee))
 cardBody(root,c,state.notes)
 const send=async(action,data={})=>{
  try{await boardPost({id,version:c.version,action,...data});boardHome()}catch(e){err(e)}
 }
 const btn=(label,action,params=()=>({}))=>{put(root,'button',label,'option').onclick=()=>send(action,params())}
 if(c.stage!=='done')btn(c.priority?'우선 처리 해제':'우선 처리','priority')
 if(!['approve','done'].includes(c.stage)){
  const sel=put(root,'select','');sel.setAttribute('aria-label','담당자 변경');memberOptions(sel,0,'담당자 선택')
  btn('담당자 변경','assign',()=>({assignee:sel.value}))
  if(['todo','doing'].includes(c.stage)){
   const rev=put(root,'select','');rev.setAttribute('aria-label','검토자 변경')
   memberOptions(rev,0,'바로 대표 승인 요청');rev.value=c.reviewer||''
   btn('검토자 변경','reviewer',()=>({reviewer:rev.value}))
  }
  if(c.assignee){
   const a=byId(c.assignee)
   if(a?.kind==='remote'||a?.provider==='codex'){
    put(root,'p','이 카드는 자동 실행되지 않아요. 셋톡 채팅에서 담당자에게 요청할 수 있어요.')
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
 put(root,'button','목록으로','full').onclick=boardHome
}

function briefCommand(text){
 if(['/보고','업무 현황','업무 현황 알려줘','진행 상황 알려줘','지금 어디까지 됐어?'].includes(text)){openBoard(4);return true}
 if(text==='/결재'){openBoard(5);return true}
 if(text==='/자료'){floorFilter=0;projectFilter='';boardMode='notes';boardHome();return true}
 return false
}
