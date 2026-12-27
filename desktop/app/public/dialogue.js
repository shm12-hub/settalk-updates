function openModelDialogue(){
 show('모델 협업',`<section id="modelDesk">
 <style>
 #modal:has(#modelDesk){width:min(680px,94vw)}
 #modelDesk{line-height:1.55;color:#263e59;font-size:14px}
 #modelDesk .pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:12px}
 #modelDesk article,#modelDesk .pair label{display:block;min-width:0;padding:14px;border-radius:16px;background:#edf4ff;margin:10px 0}
 #modelDesk article:nth-child(even){background:#e5f5ee}
 #modelDesk select,#modelDesk textarea{display:block;width:100%;box-sizing:border-box;margin:6px 0}
 #modelDesk p{white-space:pre-wrap;overflow-wrap:anywhere}
 #modelDesk small{color:#49617a;display:block;overflow-wrap:anywhere}
 #modelDesk output{color:#ab381d}
 </style>
 <button class="option" id="backToRoom">협업실로 돌아가기</button>
 
 <output role="alert"></output><div aria-live="polite" id="dialogState"></div>
 <div id="dialogHistory"></div><div id="dialogActions"></div>
 <details id="dialogNew"><summary>새 협업 시작</summary>
 <div class="pair"><label>작성 담당<select id="da"></select><select aria-label="작성 모델" id="ma"></select></label>
 <label>검토 담당<select id="dbSeat"></select><select aria-label="검토 모델" id="mb"></select></label></div>
 <p id="pairTip"></p>
 <button class="option" id="pairProbe">왕복 연결 시험 · AI 3회 호출</button>
 <label>요청<textarea maxlength="2400" rows="4" id="dialogGoal" placeholder="예) 셋톡 모바일에서 업무를 승인할 때 중복 실행을 막는 방법을 제안해 줘."></textarea></label>
 <small>요청과 이전 답변을 두 AI 서비스가 공유합니다. 민감한 정보는 제외하세요. 기본 4회, 보완 시 6회, 실패 후 재시도 포함 최대 8회 호출합니다.</small>
 <button class="primary full" id="dialogGo">두 모델로 시작</button></details></section>`)
 const el=$('modelDesk'),out=el.querySelector('output'),box=$('dialogHistory'),controls=$('dialogActions'),form=$('dialogNew')
 const [a,b,m,n,go]=['da','dbSeat','ma','mb','dialogGo'].map(id=>$(id))
 let previous='',timer,serial=0,roster=[]
 const live=()=>el.isConnected&&modal.open
 const error=e=>{out.textContent=e.message}
 $('backToRoom').onclick=()=>{clearTimeout(timer);modal.close();window.openHuddle()}
 function choices(person,models,other){
  const list=roster.find(p=>p.id===person.value)?.models||[]
  models.replaceChildren()
  for(const name of list)models.add(new Option(name,name))
  models.value=list.find(x=>x!==other)||list[0]||''
 }
 function valid(){
  go.disabled=!m.value||!n.value||a.value===b.value||m.value===n.value
  $('pairProbe').disabled=go.disabled
  $('pairTip').textContent=go.disabled?'서로 다른 모델을 선택할 수 있는 로컬 직원 두 명이 필요합니다. 출근과 CLI 연결을 확인하세요.':'이번 협업에만 적용합니다. 직원 기본 설정은 유지됩니다.'
 }
 a.onchange=()=>{choices(a,m);valid()}
 b.onchange=()=>{choices(b,n,m.value);valid()}
 m.onchange=n.onchange=valid
 function setup(people){
  roster=people
  for(const select of [a,b]){
   select.replaceChildren()
   for(const p of people)select.add(new Option(p.name+' · '+(p.provider==='agy'?'Antigravity':'Codex'),p.id))
  }
  choices(a,m)
  const alternatives=people.filter(p=>p.id!==a.value&&p.models.some(x=>x!==m.value))
  b.value=(alternatives.find(p=>p.provider!==people[0]?.provider)||alternatives[0]||people[1])?.id||''
  choices(b,n,m.value);valid()
 }
 async function send(data){
  clearTimeout(timer);serial++
  try{
   out.textContent='';go.disabled=true;$('pairProbe').disabled=true;controls.replaceChildren()
   await localAction('dialogue',data)
  }catch(e){error(e)}
  if(live())await update().catch(error)
 }
 $('pairProbe').onclick=async ()=>{
  if(await inlineCheck('임의 문자열을 두 모델이 주고받는지 실제 AI를 3회 호출해 검사합니다. 기존 협업 기록이 교체됩니다. 진행할까요?'))
   send({op:'start',probe:true,previous,goal:'연결 시험',consent:true,pair:[{id:a.value,model:m.value},{id:b.value,model:n.value}]})
 }
 go.onclick=async ()=>{
  const goal=$('dialogGoal').value.trim()
  if(!goal)return error(Error('요청을 입력하세요.'))
  if(await inlineCheck(m.value+' ↔ '+n.value+' 두 모델로 대화를 시작할까요? 이전 협업 기록은 교체됩니다.'))
   send({op:'start',previous,goal,consent:true,pair:[{id:a.value,model:m.value},{id:b.value,model:n.value}]})
 }
 let rendered=''
 async function update(){
  if(!live())return
  const token=++serial
  const {job:j,running,staff}=await localAction('dialogue',{op:'status'})
  if(!live()||serial!==token)return
  previous=j?.id||''
  form.hidden=running
  if(!running)setup(staff)
  if(!j)form.open=true
  else if(running)form.open=false
  $('dialogState').textContent=j?[j.status,j.step,j.calls+' / 8회',j.issue].filter(Boolean).join(' · '):'두 직원의 실제 연결 모델을 선택하세요.'
  const signature=previous+'-'+j?.turns.length
  if(rendered!==signature){
   rendered=signature
   box.replaceChildren()
   if(j){
    put(box,'p',j.goal)
    if(!j.probe)put(box,'button','팀 채팅에서 보기','option').onclick=()=>conversations.seeDialogue()
    else for(const t of j.turns){
     const row=put(box,'article','')
     put(row,'strong',t.stage+' · '+t.name)
     put(row,'small',t.model+' · '+new Date(t.at).toLocaleTimeString('ko-KR'))
     put(row,'p',t.text)
    }
   }
  }
  controls.replaceChildren()
  function button(label,op,msg){
   put(controls,'button',label,'option').onclick=async ()=>{if(await inlineCheck(msg))send({op,id:j.id,consent:true})}
  }
  if(j?.status==='진행 중')button('협업 중지','cancel','시작한 호출은 사용량이 발생할 수 있습니다. 중지할까요?')
  if(!running&&j){
   if(j.status==='중단됨'&&j.calls<8)button('중단 단계 재시도','retry','기존 대화를 같은 모델에 다시 전달할까요?')
   button('기록 삭제','clear','이 PC에 저장한 마지막 모델 협업 기록을 삭제할까요?')
  }
  if(running)timer=setTimeout(()=>update().catch(error),1500)
 }
 update().catch(error)
}
