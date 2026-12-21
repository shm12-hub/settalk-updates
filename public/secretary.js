const secretaryUI=(()=>{
 let selected='',last='',current,busy=false,attempt,showing=false
 const phases=['계획','작성','질문','검토','수정','완료']
 const el=(p,tag,label='',cls='')=>put(p,tag,label,cls)
 function button(p,label,fn,cls=''){
  const b=el(p,'button',label,cls);b.type='button';b.onclick=fn;return b
 }
 function choice(p,items,value,title){
  const s=el(p,'select');s.setAttribute('aria-label',title)
  for(const [k,v] of items)s.add(new Option(v,k))
  s.value=String(value);return s
 }
 async function run(d,success){
  if(busy)return
  busy=true
  const notice=$('deskNotice')
  notice.textContent=''
  try{
   const data=await localAction('secretary',d)
   if(d.op==='submit')selected=d.id
   success?.()
   last='';conversations.updateDesk(data)
  }catch(e){if(modal.open)err(e);else notice.textContent=e.message}
  finally{busy=false}
 }
 function settings(){
  show('비서실 설정','<div id="deskSettings"></div>')
  const box=$('deskSettings')
  const chief=choice(el(box,'label','비서실장'),[['','직접 분배만 사용'],...current.people.flatMap(p=>p.staff.map(a=>[a.id,p.name+' · '+a.name+(a.online?'':' (미접속)')]))],current.chief,'비서실장')
  const memo=el(el(box,'label','공통 업무 원칙'),'textarea')
  memo.value=current.memo;memo.maxLength=500;memo.rows=4;memo.placeholder='예) 보고는 결론과 근거 3줄로'
  el(box,'small','작성·지원 담당자에게만 공유해요. 검수 조건은 배정 옵션에 적어 주세요.')
  const metrics=el(box,'details')
  el(metrics,'summary','직원별 첫 검수 통과 실적')
  el(metrics,'small','확정한 검수 업무 기준 · 역할이 비슷할 때 배정에 반영해요.')
  for(const p of current.people)for(const a of p.staff)el(metrics,'p',p.name+' · '+a.name+'  '+(a.record?a.record.first+'/'+a.record.approved+'건':'기록 없음'))
  button(box,'저장',()=>run({op:'prefs',chief:chief.value,memo:memo.value.trim()},()=>modal.close()),'primary full')
 }
 function submit(){
  const goal=$('deskText').value.trim()
  if(!goal)return $('deskText').focus()
  const d={op:'submit',goal,criteria:$('deskCriteria').value?.trim()||'',must:$('deskMust').value?.trim()||'',format:$('deskFormat').value,
   assist:!!$('deskAssist').checked,merge:!!$('deskMerge').checked,scope:+$('deskScope').value,plan:$('deskPlan').checked,cap:+$('deskCap').value,review:$('deskReview').value!=='0',strict:$('deskReview').value==='2'}
  const key=JSON.stringify(d)
  if(attempt?.key!==key)attempt={id:crypto.randomUUID(),key}
  run({...d,id:attempt.id},()=>{if($('deskText').value.trim()===goal){
    $('deskText').value=''
    for(const [id,key] of [['deskCriteria','criteria'],['deskMust','must']])if($(id).value?.trim()===d[key])$(id).value=''
   }
   attempt=null;$('deskOptions').open=false})
 }
 function init(){
  const pane=document.createElement('div');pane.id='deskPane';pane.hidden=true
  $('roomThread').after(pane)
  const head=el(pane,'div','','deskRow')
  el(head,'strong','비서실').id='deskHead'
  button(head,'업무 목록',list)
  button(head,'설정',settings)
  const feed=el(pane,'div');feed.id='deskFeed';feed.setAttribute('aria-live','polite')
  const foot=el(pane,'div','','deskFoot')
  const notice=el(foot,'small');notice.id='deskNotice';notice.setAttribute('role','alert')
  const row=el(foot,'div','','deskRow')
  const scope=choice(row,[[0,'기본 사무실'],[1,'개발 사무실'],[2,'두 사무실']],Number(devMode),'업무 대상');scope.id='deskScope'
  const opts=el(foot,'details');opts.id='deskOptions'
  el(opts,'summary','배정 옵션')
  const grid=el(opts,'div','','deskRow')
  choice(grid,[[2,'최대 2회'],[8,'최대 8회'],[12,'최대 12회']],8,'호출 한도').id='deskCap'
  choice(grid,[[0,'검토 생략'],[1,'독립 검수'],[2,'다른 모델 필수']],1,'독립 검토').id='deskReview'
  const auto=el(opts,'div','','deskRow')
  for(const [id,title] of [['deskAssist','사전 협업'],['deskMerge','비서실장 통합']]){
   const cb=el(el(auto,'label',title),'input');cb.id=id;cb.type='checkbox'
  }
  const fields=el(opts,'div','','deskFields')
  for(const [id,title,limit] of [['deskCriteria','합격 기준 · 예) 근거와 예외를 포함',600],['deskMust','필수 문구 · 한 줄에 하나씩',300]]){
   const field=el(fields,'textarea');field.id=id;field.placeholder=title;field.rows=2;field.maxLength=limit;field.setAttribute('aria-label',title)
  }
  choice(grid,[['text','자유 형식'],['json','JSON 객체 검사']],'text','결과 형식').id='deskFormat'
  el(opts,'small','통합 시 기준은 최종본에 적용해요. 사전 협업은 인원과 한도가 허용할 때만 진행해요. 독립 검수에는 별도 CLI 직원이 필요해요.')
  const plan=el(el(row,'label','AI 분배 '),'input');plan.type='checkbox';plan.id='deskPlan'
  const hint=el(foot,'small');hint.id='deskHint'
  function update(){
   hint.textContent=(+scope.value===2?'두 사무실에 지시 공유 · ':'')+(plan.checked?'비서실장이 업무 분해':'사무실별 1건')+' · '+$('deskCap').selectedOptions[0].text+' · '+$('deskReview').selectedOptions[0].text+($('deskAssist').checked?' · 협업':'')+($('deskMerge').checked?' · 통합':'')
  }
  scope.onchange=()=>{
   const space=+scope.value
   plan.checked=!!current?.people.some((p,i)=>(space===2||i===space)&&p.staff.some(a=>a.id===current.chief&&a.online))
  }
  foot.onchange=update;update()
  const compose=el(foot,'div','','deskRow')
  const area=el(compose,'textarea');area.id='deskText';area.maxLength=1200;area.rows=2;area.placeholder='초안이나 분석을 맡겨보세요'
  area.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();submit()}}
  button(compose,'지시',submit,'primary')
 }
 function list(){
  show('비서실 업무','<div id="deskList"></div>')
  el($('deskList'),'small','진행 중인 지시와 최근 기록 · 최대 35건')
  if(!current?.jobs.length)el($('deskList'),'p','아직 지시한 업무가 없어요.')
  for(const j of current.jobs){
   const b=button($('deskList'),'',()=>{selected=j.id;last='';modal.close();paint(true,current)},'roomRow')
   el(b,'strong',j.goal.slice(0,64));el(b,'small',j.status+' · '+new Date(j.at).toLocaleString('ko-KR'))
  }
 }
 function modify(j,i,op){
  const t=j.tasks[i]
  show(op==='assign'?'담당자 선택':'수정 요청','<div id="deskChange"></div>')
  const box=$('deskChange')
  const value=op==='assign'?choice(box,current.people[t.space].staff.filter(a=>t.phase!==3||!t.authors.includes(a.id)&&(!j.isolate||['codex','agy'].includes(a.provider)&&a.model)&&(!j.strict||a.model&&t.model&&a.model!==t.model)).map(a=>[a.id,a.name+' · '+a.role]),'','담당자'):el(box,'textarea')
  if(op==='assign')value.selectedIndex=0
  else{value.maxLength=700;value.rows=4;el(box,'small','이 결과를 사용한 후속 단계도 다시 진행해요.')}
  button(box,'적용',()=>run({op,id:j.id,index:i,rev:j.rev,person:value.value,text:value.value},()=>modal.close()),'primary full')
 }
 function draw(feed,j){
  const act=(op,index)=>run({op,id:j.id,rev:j.rev,index})
  const card=el(feed,'article','','deskCard')
  el(card,'small',(j.high?'긴급 · ':'')+j.status+' · '+j.used+'/'+j.cap+'회 배정')
  el(card,'strong',j.goal)
  if(j.plan)el(card,'small',j.plan.name+' · '+j.tasks.length+'개 업무로 분배')
  if(j.criteria||j.must||j.format==='json'||j.isolate&&j.review){
   const rules=el(card,'details');rules.dataset.item='rules'
   el(rules,'summary','합격 기준'+(j.review?' · 독립 검수':''))
   el(rules,'p',[j.criteria||'지시 내용 충족',j.must&&'필수 문구 · '+j.must,j.format==='json'&&'JSON 객체',j.strict&&'다른 모델 필수',j.review&&'한도 내 자동 수정 최대 3회'].filter(Boolean).join('\n'))
  }
  if(j.pause)el(card,'small','새 배정을 멈췄어요. 시작된 요청은 응답을 기다려요.')
  const finished=j.tasks.filter(t=>t.phase===5).length
  const bar=el(card,'progress');bar.max=j.tasks.length;bar.value=finished
  const next=j.tasks.find(t=>t.problem||t.wait)
  el(card,'p',j.closed==='취소'?'새 호출을 중단했어요. 전달된 요청은 끝날 수 있어요.':finished===j.tasks.length?'결과 '+finished+'건 준비됨 · '+(j.review?'검토 완료':'검토 생략'):finished+'/'+j.tasks.length+' 완료'+(next?' · '+(next.problem||next.wait):''))
  if(!j.closed){
   const actions=el(card,'div','','deskRow')
   if(j.status==='결과 확인')button(actions,'결과 확정',()=>act('accept'),'primary')
   else{
    button(actions,j.pause?'재개':'일시 정지',()=>act('pause'))
    button(actions,j.high?'긴급 해제':'긴급',()=>act('priority'))
   }
   button(actions,'중지',()=>{if(confirm('남은 업무를 취소할까요? 전달된 요청은 사용량이 발생할 수 있어요.'))act('cancel')})
  }
  for(const [i,t] of j.tasks.entries()){
   const box=el(feed,'article','','deskCard')
   el(box,'small',(t.final?'최종 통합':current.people[t.space].name)+' · '+phases[t.phase]+(t.rounds?' · 자동 수정 '+t.rounds+'/3':'')+(t.deps.length?' · '+t.deps.map(n=>n+1).join(', ')+'번 결과 사용':''))
   if(j.tasks.length>1||t.goal!==j.goal)el(box,'strong',(i+1)+'. '+t.goal)
   if(t.call)el(box,'p',t.call.name+' · '+(t.call.started?'작성 중':t.call.received?'수신':'전달 대기'))
   if(!j.closed&&(t.problem||t.wait))el(box,'p',t.problem||t.wait,'deskWarn')
   if(t.result){
    if(t.phase===5)el(box,'p',t.result.slice(0,95)+(t.result.length>95?'…':''))
    const sec=el(box,'details');sec.dataset.item='r'+i
    el(sec,'summary','결과 보기');el(sec,'p',t.result)
    if(t.review)el(sec,'p',t.review)
   }
   if(t.history.length){
    const log=el(box,'details');log.dataset.item='h'+i;el(log,'summary','대화 '+t.history.length+'건')
    for(const m of t.history){el(log,'small',m.name+' · '+m.stage+' · '+new Date(m.at).toLocaleTimeString('ko-KR'));el(log,'p',m.text)}
   }
   if(!j.closed&&!t.call&&!j.pause){
    const row=el(box,'div','','deskRow')
    if(t.phase===0)button(row,'간편 분배',()=>act('simple',i))
    if(t.problem&&!t.escalated)button(row,'재시도',()=>{if(confirm('이전 응답을 확인했나요? 필요하면 호출 한도를 최대 2회 늘려 재시도해요.'))act('retry',i)})
    if(!t.escalated&&[1,3].includes(t.phase))button(row,'담당 지정',()=>modify(j,i,'assign'))
    if(t.result)button(row,'수정 요청',()=>modify(j,i,'revise'))
   }
  }
 }
 function paint(open,data){
  if(!$('deskPane'))init()
  $('deskPane').hidden=!open
  if(!open){showing=false;return}
  if(!isDesktopPC){
   if(!showing){$('deskPane').textContent='비서실 확인 중';api('desk-summary').then(x=>$('deskPane').textContent='기본 사무실 미확정 업무 '+x.count+'건 · 상세 내역은 PC에서 확인하세요.').catch(()=>$('deskPane').textContent='비서실은 PC에서 열어 주세요.')}
   showing=true;return
  }
  showing=true
  if(!data){$('deskNotice').textContent='비서실 연결 중…';$('deskPane').inert=true;return}
  $('deskPane').inert=false
  if($('deskNotice').textContent==='비서실 연결 중…'||data.error)$('deskNotice').textContent=data.error||''
  current=data
  const j=data.jobs.find(j=>j.id===selected)||data.jobs[0]
  const stamp=[j?.id,j?.rev,...data.people.map(p=>p.name),data.chief].join('|')
  if(stamp===last)return
  const feed=$('deskFeed'),same=selected===j?.id,pos=same?feed.scrollTop:0
  const first=!last
  if(first&&!selected&&data.chief){
   const scope=+$('deskScope').value
   $('deskPlan').checked=data.people.some((p,i)=>(scope===2||scope===i)&&p.staff.some(a=>a.id===data.chief&&a.online))
   $('deskOptions').parentNode.onchange()
  }
  const expanded=new Set(same?[...feed.querySelectorAll('details[open]')].map(d=>d.dataset.item):[])
  selected=j?.id||'';last=stamp
  const chief=data.people.flatMap(p=>p.staff).find(a=>a.id===data.chief)
  $('deskHead').textContent=chief?'비서실 · '+chief.name:'비서실'
  data.people.forEach((p,i)=>$('deskScope').options[i].text=p.name)
  feed.replaceChildren()
  if(j)draw(feed,j)
  else{el(feed,'strong','어떤 일을 맡길까요?');el(feed,'p','AI 분배를 켜려면 설정에서 비서실장을 지정하세요. 외부 게시나 원본 변경은 실행하지 않아요.')}
  for(const s of feed.querySelectorAll('details'))if(expanded.has(s.dataset.item))s.open=true
  feed.scrollTop=pos
 }
 return {paint,select(id){selected=id;last=''}}
})()
