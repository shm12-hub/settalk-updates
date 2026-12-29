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
   if(['brief','coordinate'].includes(d.op))conversations.updateDesk(data)
   if(d.op==='submit')selected=d.id
   success?.(data)
   last='';conversations.updateDesk(data)
  }catch(e){if(modal.open)err(e);else notice.textContent=e.message}
  finally{busy=false}
 }
 let chosen=[],version=0
 function useSkills(items,rev){
  chosen=items;version=rev
  $('deskSkills').textContent=chosen.length?'스킬 · '+chosen.length:'스킬'
  $('deskSelected').textContent=chosen.map(s=>s.name).join(' + ')
  $('deskSelected').hidden=!chosen.length
 }
 function manage(data=current,ids=chosen.map(s=>s.id)){
  const {items,revision}=data.skills
  const selected=new Set(ids.filter(id=>items.some(s=>s.id===id)))
  const staff=[['','자동 배정'],...data.people.flatMap((p,i)=>p.staff.map(a=>[i+':'+a.id,p.name+' · '+a.name]))]
  function open(){
   show('업무 스킬','<div id="skillBox"></div>')
   return $('skillBox')
  }
  function change(d){
   run({...d,skillsRevision:revision},fresh=>{
    const keep=id=>fresh.skills.items.some(s=>s.id===id)
    const next=[...selected].filter(keep)
    if(d.op==='skill-save'&&!d.skillId&&next.length<3)next.push(fresh.skills.items.at(-1).id)
    // A change to another skill must not invalidate an unchanged selection.
    if(chosen.length&&version===revision){
     const updated=chosen.map(old=>fresh.skills.items.find(item=>item.id===old.id))
     if(updated.every((s,i)=>s&&JSON.stringify(s)===JSON.stringify(chosen[i])))useSkills(updated,fresh.skills.revision)
     else useSkills([],0)
    }
    if($('skillBox')&&modal.open)manage(fresh,next)
   })
  }
  function listSkills(){
   const box=open()
   el(box,'small','이 업무에 최대 3개 · 작성과 지원에 적용하고 독립 검수에는 기준만 전달해요.')
   if(chosen.length&&version!==revision)el(box,'p','목록이 변경됐어요. 선택을 확인하고 다시 적용해 주세요.')
   const area=el(box,'div','','skillList')
   for(const s of items){
    const row=el(area,'div','','deskRow')
    const label=el(row,'label')
    const tick=el(label,'input');tick.type='checkbox';tick.checked=selected.has(s.id)
    el(label,'span',s.name)
    tick.onchange=()=>{
     if(tick.checked&&selected.size>=3){tick.checked=false;return err(Error('최대 3개까지 선택하세요.'))}
     if(tick.checked)selected.add(s.id);else selected.delete(s.id)
     $('error').textContent=''
    }
    button(row,'편집',()=>edit(s))
    const info=el(area,'details')
    el(info,'summary',staff.find(([id])=>id===s.preferred)?.[1]||'담당자 없음 · 자동 배정')
    el(info,'p',s.method);el(info,'p','검수 기준 · '+s.criteria)
   }
   const row=el(box,'div','','deskRow')
   button(row,'+ 새 스킬',()=>edit())
   button(row,'선택 적용',()=>{
    useSkills([...selected].map(id=>items.find(s=>s.id===id)),revision)
    modal.close()
   },'primary')
   const examples=el(box,'details');examples.open=!items.length
   el(examples,'summary','예시로 시작하기')
   const chips=el(examples,'div','','deskRow')
   for(const [name,method,criteria] of [
    ['자료 조사','제공된 자료에서 주장과 출처를 짝지어 정리하고 추정은 구분하세요.','주요 수치마다 출처 또는 확인 필요 표시가 있다.'],
    ['업무 설계','목표와 제약을 먼저 적고 선행 작업부터 순서대로 정리하세요.','단계마다 담당과 완료 조건이 있다.'],
    ['개발 계획','기존 동작을 유지하며 최소 변경 범위와 복구 방법을 제안하세요.','영향 범위, 테스트 방법, 복구 절차가 있다.'],
    ['코드 리뷰','제공된 코드에서 재현 가능한 오류를 영향도순으로 검토하세요.','지적마다 위치, 발생 조건과 수정 제안이 있다.'],
    ['테스트 설계','정상, 경계값, 실패 상황별 입력과 예상 출력을 표로 정리하세요.','세 유형이 모두 있고 계획과 실행 결과가 구분된다.'],
    ['쉬운 글쓰기','결론을 먼저 쓰고 전문 용어는 일상적인 예시로 설명하세요.','첫 문단에 결론이 있고 중복된 설명이 없다.'],
    ['데이터 분석','기간과 단위를 맞춰 비교하고 결측치와 한계를 밝히세요.','비교 기준이 명확하고 근거 없는 인과 추정이 없다.']
   ])button(chips,name,()=>edit({name,method,criteria}))
  }
  function edit(s={}){
   const box=open()
   function field(label,value,max,rows){
    const input=el(el(box,'label',label),rows?'textarea':'input')
    input.value=value||'';input.maxLength=max
    if(rows)input.rows=rows
    return input
   }
   const name=field('스킬 이름',s.name,32)
   const method=field('작업 방법',s.method,16384,4)
   const criteria=field('검수 기준',s.criteria,300,2)
   const who=choice(el(box,'label','우선 담당자'),staff,s.preferred||'','우선 담당자')
   el(box,'small','배정이 어려우면 다른 직원이 맡아요. 지침은 선택한 업무의 AI에 전달되니 비밀 정보는 빼 주세요.')
   const row=el(box,'div','','deskRow')
   button(row,'목록',listSkills)
   if(s.id)button(row,'삭제',async ()=>{if(await inlineCheck('스킬을 삭제할까요? 기존 업무는 유지돼요.'))change({op:'skill-delete',skillId:s.id})})
   button(row,'저장',()=>change({op:'skill-save',skillId:s.id,name:name.value,method:method.value,criteria:criteria.value,preferred:who.value}),'primary')
  }
  listSkills()
 }
 function repeat(data=current){
  show('반복 업무','<div id="repeatBox"></div>')
  const box=$('repeatBox')
  const action=(op,r,opts={})=>run({op,id:r.id,...opts},repeat)
  const days=['일','월','화','수','목','금','토']
  for(const r of data.routines||[]){
   const item=el(box,'details')
   el(item,'summary',(r.enabled?'':'[정지] ')+r.time+' · '+r.goal.slice(0,44))
   el(item,'p',data.people[r.scope].name+' · '+(r.every==='cron'?r.cron:r.every==='weekly'?'매주 '+days[r.day]+'요일':r.every==='daily'?'매일':'평일')+' · '+r.goal)
   if(r.steps.length)el(item,'p',r.steps.join(' → '))
   if(r.skills?.length)el(item,'p',r.skills.join(' + '))
   if(r.enabled)el(item,'small','다음 실행 '+new Date(r.next).toLocaleString('ko-KR'))
   if(r.last)el(item,'small','최근 접수 '+new Date(r.last).toLocaleString('ko-KR'))
   if(r.issue)el(item,'p','최근 실행 보류 · '+r.issue)
   const row=el(item,'div','','deskRow')
   button(row,'지금 실행',()=>action('routine-run',r))
   button(row,r.enabled?'일시 정지':'재개',()=>action('routine-toggle',r,{enabled:!r.enabled}))
   button(row,'삭제',async ()=>{if(await inlineCheck('예약만 삭제할까요? 접수한 업무는 유지돼요.'))action('routine-delete',r)})
  }
  const part=el(box,'details');part.open=!data.routines?.length
  el(part,'summary','＋ 반복 업무 추가')
  const goal=el(part,'textarea');goal.rows=2;goal.maxLength=1200;goal.value=$('deskText').value||'';goal.placeholder='예) 이번 주 업무를 요약해 줘'
  const row=el(part,'div','','deskRow')
  const office=choice(row,data.people.map((p,i)=>[i,p.name]).filter(([i])=>!officeId||i===1),+$('deskScope').value===2?Number(devMode):+$('deskScope').value,'담당 사무실')
  const every=choice(row,[['weekdays','평일'],['daily','매일'],['weekly','매주'],['cron','크론식']],'weekdays','반복')
  const day=choice(row,days.map((x,i)=>[i,x+'요일']),1,'요일')
  const cron=el(row,'input');cron.placeholder='0 9 * * 1-5';cron.hidden=true
  day.hidden=true;every.onchange=()=>{day.hidden=every.value!=='weekly';cron.hidden=every.value!=='cron';time.hidden=!cron.hidden}
  const time=el(row,'input');time.type='time';time.value='09:00';time.setAttribute('aria-label','시작 시각')
  const more=el(part,'details');el(more,'summary','단계 지정 · 생략하면 자동 분배')
  const steps=el(more,'textarea');steps.rows=4;steps.placeholder='한 줄에 한 단계, 최대 4단계\n자료 정리\n초안 작성\n최종 요약'
  const criteria=el(more,'textarea');criteria.rows=2;criteria.maxLength=600;criteria.placeholder='검수 기준 (선택)'
  if(chosen.length)el(part,'small','선택한 스킬 저장 · '+chosen.map(s=>s.name).join(', '))
  el(part,'small','PC 시간 기준 · 실행 중인 셋톡에서 회당 최대 12회 호출. 꺼져 있던 동안 놓친 일정은 한 번만 접수해요.')
  button(part,'예약 저장',()=>run({op:'routine-add',scope:+office.value,goal:goal.value,cron:cron.value,every:every.value,day:+day.value,time:time.value,steps:steps.value.split('\n').map(x=>x.trim()).filter(Boolean),criteria:criteria.value.trim(),skillIds:chosen.map(s=>s.id),skillsRevision:version},repeat),'primary full')
 }
 async function policy(person=''){
  const code=state.officeCode
  let data
  try{data=await localAction('secretary',{op:'view'});await refresh()}catch(e){err(e);return}
  if(code!==state.officeCode)return
  const staff=state.team.filter(a=>a.kind==='guest')
  const version=state.staffVersion||0
  show('사내 업무지침 · 하네스','<div id="policyBox"></div>')
  const box=$('policyBox')
  const field=(title,value,rows,limit)=>{
   const input=el(el(box,'label',title),'textarea')
   input.rows=rows;input.maxLength=limit;input.value=value||''
   return input
  }
  const areaVersion=state.areaVersion||0
  const scope=person==='office'?'office':person.startsWith('room:')?'room':''
  const level=Number(person.split(':')[1])
  const select=choice(el(box,'label','적용 대상'),[['','전사 공통'],['office','사무실 · '+state.title+(state.officeGuide?' ✓':'')],...workAreas.map(n=>['room:'+n,'팀 · '+levels[n]+(state.roomGuides?.[n]?' ✓':'')]),...staff.map(a=>[a.id,a.name+' · '+a.role+(state.org?.[a.id]?.guide?' ✓':'')])],person,'지침 적용 대상')
  const member=staff.find(a=>a.id===person)
  const status=el(box,'small');status.setAttribute('role','status')
  let dirty=false
  const changed=()=>{dirty=true;status.textContent='저장 전 변경 사항이 있어요.'}
  const leave=async ()=>!dirty||await inlineCheck('저장하지 않은 변경을 버릴까요?')
  select.onchange=async()=>{if(await leave())policy(select.value);else select.value=person}
  $('close').onclick=async()=>{if(await leave())modal.close()}
  modal.oncancel=async e=>{e.preventDefault();if(await leave())modal.close()}
  let harness,checklist,guide
  if(scope){
   const saved=scope==='office'?state.officeGuide:state.roomGuides?.[level]
   const members=staff.filter(a=>scope==='office'||a.level===level)
   status.textContent=state.title+' · 적용 직원 '+members.length+'명 '+members.map(a=>a.name).join(', ')
   guide=field((scope==='office'?state.title:levels[level])+' 업무지침',saved,7,1500)
   guide.placeholder='이곳에서 공통으로 따를 작업 방식과 기준을 입력하세요.'
   el(box,'small',[data.harness&&'전사 · '+data.harness,scope==='room'&&state.officeGuide&&'사무실 · '+state.officeGuide].filter(Boolean).join(' / ')||'상위 지침 미설정')
  }else if(!member){
   status.textContent=(data.harness||data.checklist?'공통 지침 적용 중 · 버전 '+data.policyVersion:'공통 지침 미설정')+' · 직원별 설정은 위에서 이름을 선택하세요.'
   harness=field('사내 업무지침',data.harness,6,3000)
   harness.placeholder='예) 사실과 추정을 구분하고, 확인하지 못한 정보는 미확인으로 표시한다.'
   checklist=field('공통 합격 기준',data.checklist,4,3000)
   checklist.placeholder='예) 근거 누락이나 모순이 있으면 반려하고 수정할 부분을 명시한다.'
  button(box,'기본 지침과 기준 채우기',async ()=>{
   if((harness.value||checklist.value)&&!await inlineCheck('편집 중인 지침과 기준을 기본 예시로 바꿀까요?'))return
   harness.value='목표와 요구사항을 분석하고 작업 순서를 정한다. 자료의 근거와 불확실성을 구분한다. 개인정보와 인증정보를 제외한다. 성능, 비용과 예외 상황을 확인하고 제출 전 스스로 수정한다. 수행하지 않은 검증을 했다고 보고하지 않는다.'
   checklist.value='목표와 필수 항목 충족, 근거와 수치 일치, 중복·모순·비밀정보 없음, 읽기 쉬운 표현. 개발은 오류 처리와 검증 결과, 게시물은 출처와 공개 적합성을 확인한다. 차단 결함이 하나라도 있으면 반려한다.'
   changed()
  },'option')
  }else{
   const saved=state.org?.[member.id]?.guide||''
   status.textContent=(saved?'개인 지침 적용 중':'개인 지침 미설정')+' · '+data.people[Number(devMode)].name
   guide=field(member.name+' 전용 업무지침',saved,7,1500)
   guide.placeholder='담당 범위, 작업 순서, 결과 형식과 금지 사항을 적어 주세요.'
   const preview=el(box,'details');preview.open=true
   el(preview,'summary','적용 미리보기')
   const output=el(preview,'p')
   const paint=()=>{output.textContent=[data.harness&&'사내 · '+data.harness,state.officeGuide&&'사무실 · '+state.officeGuide,state.roomGuides?.[member.level]&&'팀 · '+levels[member.level]+' · '+state.roomGuides[member.level],guide.value.trim()&&'개인 · '+guide.value.trim(),data.checklist&&'합격 기준 · '+data.checklist].filter(Boolean).join('\n\n')||'설정된 지침이 없어요.'}
   guide.oninput=paint;paint()
  }
  box.oninput=e=>{if(e.target.tagName==='TEXTAREA')changed()}
  el(box,'small','저장하면 새 요청부터 적용돼요. 비서실의 기존 업무는 시작 당시 공통 기준을 유지해요. 독립 검토자는 본인 지침과 합격 기준으로 결과만 검토해요. 비밀번호와 토큰은 입력하지 마세요.')
  const save=button(box,'저장하고 적용',async()=>{
   if(save.disabled)return
   save.disabled=select.disabled=true
   for(const el of box.querySelectorAll('textarea,button'))el.disabled=true
   try{
    if(scope){
     await api('board',{action:'scope-guide',scope,level,expectedOffice:code,version:areaVersion,guide:guide.value.trim()})
    }else if(member){
     await api('board',{action:'guide',expectedOffice:code,id:member.id,rank:staffRank(member),staffVersion:version,guide:guide.value.trim()})
    }else{
     const result=await localAction('secretary',{op:'policy',policyVersion:data.policyVersion,harness:harness.value.trim(),checklist:checklist.value.trim()})
     conversations.updateDesk(result)
    }
    dirty=false
    if(box.isConnected){
     await policy(person)
     const info=$('policyBox')?.querySelector('small')
     if(info)info.textContent='저장 완료 · '+info.textContent
    }
   }catch(e){if(box.isConnected)err(e)}
   finally{for(const el of box.querySelectorAll('textarea,button,select'))el.disabled=false}
  },'primary full')
 }
 function settings(){
  show('비서실 설정','<div id="deskSettings"></div>')
  const box=$('deskSettings')
  const heads=current.people.map((p,i)=>{
   if(officeId&&!i)return {value:''}
   const id=current.assignments?.[i]??(p.staff.some(a=>a.id===current.chief)?current.chief:'')
   const name=p.staff.find(a=>a.id===current.chiefs?.[i])?.name
   return choice(el(box,'label',p.name+' · 비서실장'),[['','자동 선정'+(!id&&name?' · '+name:'')],...p.staff.map(a=>[a.id,a.name+(a.online?'':' (미접속)')])],id,'비서실장')
  })
  const memo=el(el(box,'label','작성자 전용 메모'),'textarea')
  memo.value=current.memo;memo.maxLength=500;memo.rows=4;memo.placeholder='예) 보고는 결론과 근거 3줄로'
  el(box,'small','작성·지원 담당자에게만 공유해요. 검수 조건은 배정 옵션에 적어 주세요.')
  const metrics=el(box,'details')
  el(metrics,'summary','직원별 첫 검수 통과 실적')
  el(metrics,'small','확정한 검수 업무 기준 · 역할이 비슷할 때 배정에 반영해요.')
  for(const p of current.people)for(const a of p.staff)el(metrics,'p',p.name+' · '+a.name+'  '+(a.record?a.record.first+'/'+a.record.approved+'건':'기록 없음'))
  button(box,'저장',()=>run({op:'prefs',heads:heads.map(x=>x.value),memo:memo.value.trim()},()=>modal.close()),'primary full')
 }
 function submit(){
  const goal=$('deskText').value.trim()
  if(!goal)return $('deskText').focus()
  if($('deskSend').disabled)return
  const d={op:'submit',autoTier:!!$('autoTier680')?.checked,goal,criteria:$('deskCriteria').value?.trim()||'',must:$('deskMust').value?.trim()||'',format:$('deskFormat').value,
   assist:!!$('deskAssist').checked,merge:!!$('deskMerge').checked,scope:+$('deskScope').value,plan:$('deskPlan').checked,cap:+$('deskCap').value,review:$('deskReview').value!=='0',strict:$('deskReview').value==='2'}
  if(chosen.length){d.skillIds=chosen.map(s=>s.id);d.skillsRevision=version}
  const key=JSON.stringify(d)
  if(attempt?.key!==key)attempt={id:crypto.randomUUID(),key}
  run({...d,id:attempt.id},()=>{if($('deskText').value.trim()===goal){
    $('deskText').value=''
    useSkills([],0)
    for(const [id,key] of [['deskCriteria','criteria'],['deskMust','must']])if($(id).value?.trim()===d[key])$(id).value=''
   }
   attempt=null
   if(!$('deskText').value)resetOptions()
   updateSummary()})
 }
 async function brief(){
  try{
   const {chief,rows}=await localAction('secretary',{op:'brief-list'})
   show('비서실장 보고 분석','<div id="briefBox"></div>')
   const box=$('briefBox')
   if(!chief)return el(box,'p','비서실 관리에서 이 사무실의 비서실장을 지정해 주세요.')
   if(!rows.length)return el(box,'p','아직 분석할 보고가 없어요.')
   el(box,'p',chief.name+'에게 전달할 보고를 최대 5건 선택하세요. 결과와 검토 기록을 읽고 충돌, 결재 사항, 우선순위와 담당자를 제안해요. AI 구독 사용량이 차감됩니다.')
   const selectedRows=new Set(),id=crypto.randomUUID()
   const submit=button(box,'선택한 보고 분석',()=>run({op:'brief',id,expectedChief:chief.id,keys:[...selectedRows]},()=>openOrder(id)),'primary full')
   submit.disabled=true
   for(const r of rows.sort((a,b)=>Number(b.urgent)-Number(a.urgent)||b.at-a.at)){
    const label=el(box,'label','','option')
    const input=el(label,'input');input.type='checkbox';input.style.width='auto'
    label.append(' '+[r.kind,r.author,r.status].filter(Boolean).join(' · '))
    el(label,'p',r.title.slice(0,150))
    input.onchange=()=>{
     if(input.checked&&selectedRows.size===5){input.checked=false;return err(Error('5건까지 선택할 수 있어요.'))}
     if(input.checked)selectedRows.add(r.key);else selectedRows.delete(r.key)
     submit.disabled=!selectedRows.size
     submit.textContent='선택한 보고 분석 · '+selectedRows.size+'건'
    }
   }
  }catch(e){err(e)}
 }
 function openOrder(id){
  selected=id;last='';modal.close();conversations.enter('secretary')
 }
 function coordinate(j){
  show('후속 업무 배정','<div id="coordinateBox"></div>')
  const box=$('coordinateBox'),id=crypto.randomUUID()
  const result=el(box,'details');result.open=true
  el(result,'summary','비서실장 분석');el(result,'p',j.tasks[0].result).style.whiteSpace='pre-wrap'
  const people=current.people[j.spaces[0]].staff
  const person=choice(el(box,'label','담당자'),[['','직원 선택'],...people.map(a=>[a.id,a.name+' · '+a.role+(a.online?(a.busy?' · 업무 중':' · 접속 중'):' · 접속 대기')])],'','후속 담당자')
  const goal=el(el(box,'label','후속 업무와 완료 조건'),'textarea');goal.rows=4;goal.maxLength=1000
  function toggle(title){
   const label=el(box,'label'),input=el(label,'input')
   input.type='checkbox';input.style.width='auto';label.append(' '+title)
   return input
  }
  const high=toggle('긴급 우선 배정'),review=toggle('작성자와 분리해 검토')
  el(box,'small','담당자에게 분석 내용도 전달합니다. 원본 결재 상태는 유지돼요.')
  const assign=button(box,'업무 배정',async()=>{
   if(!goal.value.trim()||!person.value)return err(Error('담당자와 할 일을 입력하세요.'))
   const request={id,parent:j.id,rev:j.rev,goal:goal.value,person:person.value,high:high.checked,review:review.checked}
   assign.disabled=true
   try{
    const {repeatId,at}=await localAction('secretary',{op:'repeat-check',...request})
    if(!box.isConnected||!modal.open)return
    if(repeatId&&!await inlineCheck(new Date(at).toLocaleString('ko-KR')+'에 같은 담당자가 이미 완료한 업무입니다. AI 사용량이 다시 차감될 수 있어요. 재실행할까요?'))return
    await run({op:'coordinate',...request,repeatId},()=>openOrder(id))
   }catch(e){err(e)}finally{assign.disabled=false}
  },'primary full')
 }
 function memories(parent,a,changed){
  const panel=el(parent,'details')
  el(panel,'summary','장기 기억 · 업무 경험')
  const content=el(panel,'div')
  let loading=false,draft=()=>null,commit=()=>{}
  async function load(op='memory-view',fields={}){
   if((op==='memory-rate'||op==='memory-pin'||op==='memory-remove'||op==='memory-view'||op==='memory-clear')&&draft()&&!await inlineCheck('저장하지 않은 기억 설정을 버리고 계속할까요?'))return
   if(loading)return
   loading=true;content.inert=true
   try{
    const m=await localAction('secretary',{op,owner:a.id,...fields})
    content.replaceChildren()
    el(content,'p','비서실에서 확정한 업무와 독립 검토를 통과한 개별 결과를 이 PC에 최대 50건 보관해요. 고정한 경험은 관련된 업무에서 우선 참고해요. 관련 경험 최대 3건을 계획·작성·수정에 참고해요. 독립 검토와 게시 작업에는 쓰지 않아요.')
    const label=el(content,'label'),enabled=el(label,'input')
    enabled.type='checkbox';enabled.checked=m.enabled;enabled.style.width='auto';label.append(' 경험 저장 및 활용')
    const note=el(content,'textarea');note.value=m.note;note.placeholder='직원이 기억할 선호나 작업 방법';note.maxLength=800;note.rows=3
    const rev={revision:m.revision}
    draft=()=>note.value.trim()===m.note&&enabled.checked===m.enabled?null:{...rev,owner:a.id,note:note.value,enabled:enabled.checked}
    commit=revision=>{rev.revision=revision;m.note=note.value.trim();m.enabled=enabled.checked}
    el(content,'small','직원 관리의 변경 저장 버튼으로도 기억을 함께 저장할 수 있어요.')
    button(content,'기억 설정 저장',()=>load('memory-edit',{...rev,note:note.value,enabled:enabled.checked}),'option')
    button(content,'기억 다시 읽기',()=>load(),'option')
    if(op!=='memory-view')el(content,'small','기억 변경을 저장했어요.')
    const query=el(content,'input');query.type='search';query.placeholder='목표, 결과, 검토 내용 검색'
    const matches=[]
    query.oninput=()=>{for(const [row,text] of matches)row.hidden=!text.includes(query.value.trim().toLowerCase())}
    const repeats=new Map()
    for(const x of m.entries)if(x.correction&&!x.excluded)repeats.set(x.correction,(repeats.get(x.correction)||0)+1)
    for(const [text,count] of repeats)if(count>1)el(content,'p','반복 수정 '+count+'건 · '+text)
    for(const x of m.entries){
     const row=el(content,'details');el(row,'summary',(x.pinned?'📌 ':'')+new Date(x.at).toLocaleDateString('ko-KR')+' · '+x.goal.slice(0,55))
     el(row,'p',x.result);if(x.lesson)el(row,'p','검토 · '+x.lesson)
     el(row,'small',x.excluded?'자동 참고 제외 중':x.helpful?'관련 업무에서 우선 참고':'관련 업무에서 자동 참고')
     const rate=rating=>load('memory-rate',{...rev,key:x.key,rating})
     button(row,x.helpful?'우선 참고 해제':'도움 됨',()=>rate(x.helpful?'neutral':'helpful'))
     button(row,x.excluded?'자동 참고 복원':'자동 참고 제외',()=>rate(x.excluded?'neutral':'excluded'))
     if(x.uses>1)el(row,'small','같은 결과 승인 '+x.uses+'회')
     if(x.correction||x.lesson)button(row,'기억 메모에 추가 후 편집',()=>{
      const text=[note.value,x.goal+' · '+(x.correction||x.lesson)].filter(Boolean).join('\n')
      if(text.length>note.maxLength)return err(Error('메모를 800자 이내로 줄여 주세요.'))
      note.value=text;note.dispatchEvent(new Event('input',{bubbles:true}));note.focus()
     })
     matches.push([row,[x.goal,x.result,x.lesson].join(' ').toLowerCase()])
     if(isDesktopPC){
      const promote=el(row,'details')
      el(promote,'summary','이 경험으로 스킬 만들기')
      const title=el(promote,'input');title.value=x.goal.slice(0,32);title.maxLength=32;title.setAttribute('aria-label','새 스킬 이름')
      const method=el(promote,'textarea');method.maxLength=16384;method.rows=4
      method.value='목표를 확인하고 다음 작업을 수행한다. '+x.goal
      method.setAttribute('aria-label','스킬 작업 방법')
      const criteria=el(promote,'textarea');criteria.maxLength=300
      criteria.value=(x.correction||x.lesson||'요청한 결과와 근거를 확인한다.').slice(0,300)
      criteria.setAttribute('aria-label','스킬 검수 기준')
      el(promote,'small','개인 기억에서 가져온 초안입니다. 민감한 내용을 지우고 확인하면 비서실 공용 스킬로 등록됩니다. 원본 결과는 복사하지 않습니다.')
      const note=el(promote,'small')
      const save=button(promote,'검토한 스킬 등록',async()=>{
       save.disabled=true
       try{
        const v=await localAction('secretary',{op:'view'})
        await localAction('secretary',{op:'skill-save',skillsRevision:v.skills.revision,name:title.value,method:method.value,criteria:criteria.value,preferred:Number(devMode)+':'+a.id})
        note.textContent='등록 완료 · 비서실에서 스킬을 선택해 사용하세요.'
       }catch(e){note.textContent=e.message;save.disabled=false}
      },'option')
     }
     button(row,x.pinned?'고정 해제':'경험 고정',()=>load('memory-pin',{...rev,key:x.key}))
     button(row,'이 경험 삭제',()=>load('memory-remove',{...rev,key:x.key}))
    }
    button(content,'기억 전체 비우기',async ()=>{if(await inlineCheck('저장한 메모와 경험을 삭제할까요? 기존 업무 기록은 유지됩니다.'))load('memory-clear',rev)})
   }catch(e){el(content,'p',e.message);button(content,'다시 읽기',()=>load())}
   finally{loading=false;content.inert=false;changed()}
  }
  panel.ontoggle=()=>{if(panel.open&&!content.childElementCount)load()}
  return {pending:()=>loading,draft:()=>draft(),commit:revision=>commit(revision)}
 }
 function individual(data=current,scope=Number(devMode),id='',message=''){
  show('개별 오케스트레이션','<div id="individualBox"></div>')
  const box=$('individualBox'),office=data.people[scope]
  const field=title=>el(box,'label',title)
  const spaces=choice(field('사무실'),data.people.map((p,i)=>[i,p.name]).filter(([i])=>!officeId||i===1),scope,'사무실 선택')
  spaces.onchange=()=>individual(data,+spaces.value)
  const rules=(data.individual||[]).filter(x=>x.scope===scope)
  const users=office.staff.map(a=>[a.id,a.name+(a.online?'':' · 미접속')+(rules.find(r=>r.owner===a.id)?.enabled?' · 자동':'')])
  for(const r of rules)if(!office.staff.some(a=>a.id===r.owner))users.push([r.owner,r.name+' · 연결 해제'])
  if(!users.length){el(box,'p','직원 등록 후 연결을 완료해 주세요.');return}
  const owner=id||users[0][0],r=rules.find(x=>x.owner===owner)
  const employee=choice(field('실행 직원'),users,owner,'실행 직원')
  employee.onchange=()=>individual(data,scope,employee.value)
  const ref={scope,owner,revision:r?.revision||0}
  const refreshRule=op=>run({...ref,op},fresh=>individual(fresh,scope,op==='individual-delete'?'':owner,op==='individual-stop'?'중지했어요.':'설정을 삭제했어요.'))
  if(message)el(box,'strong',message)
  if(r){
   const j=data.jobs.find(j=>j.id===r.lastJob)
   const status=el(box,'div','','individualStatus')
   el(status,'strong',r.hold?'예약 보류':r.enabled?'자동 실행 중':'수동 실행')
   if(r.delays&&r.issue)el(status,'small','실행 대기 '+r.delays+'회 · 연결과 진행 중인 업무를 다시 확인해요.')
   if(r.issue&&!r.next)el(status,'small',r.issue)
   if(r.next)el(status,'small',(r.issue?r.issue+' · 재확인 ':'다음 실행 ')+new Date(r.next).toLocaleString('ko-KR'))
   if(j)button(status,'최근 업무 · '+j.status,()=>openOrder(j.id),'option')
   if(r.enabled||j&&!j.closed)button(status,'예약 및 진행 업무 중지',async ()=>{if(await inlineCheck('이 직원의 반복 예약과 남은 단계를 중지할까요? 이미 전달된 요청은 끝날 수 있어요.'))refreshRule('individual-stop')},'option')
  }
  const a=office.staff.find(x=>x.id===owner)
  if(a){
   const planner=choice(field('계획 담당'),[[owner,'본인 · '+a.name],...office.staff.filter(x=>x.id!==owner&&isPCStaff(x.provider)&&x.model).map(x=>[x.id,x.name+' · '+x.model])],r?.planner||owner,'계획 담당')
   const models=field('계획 모델')
   let model
   function load(){
    models.textContent='계획 모델'
    const p=office.staff.find(x=>x.id===planner.value)
    model=choice(models,[['',p?.model?'직원 기본값 · '+p.model:'연결된 에이전트 기본값'],...(p?.options||[]).map(o=>[o.model,o.model+' · '+o.effort])],r?.planner===p?.id?r?.model||'':'','계획 모델')
   }
   planner.onchange=load;load()
   const goal=el(field('업무 목표'),'textarea');goal.rows=3;goal.maxLength=1000;goal.placeholder='예) 다음 주 인스타그램 콘텐츠 3건을 기획하고 초안을 작성해 주세요.';goal.value=r?.goal||''
   const criteria=el(field('완료 조건 (선택)'),'textarea');criteria.rows=2;criteria.maxLength=400;criteria.value=r?.criteria||''
   const interval=choice(field('자동 실행 간격'),[15,30,60,120,240,480,1440].map(n=>[n,n<60?n+'분':n/60+'시간']),r?.minutes||60,'자동 실행 간격')
   function toggle(title,value){
    const row=field(''),input=el(row,'input');input.type='checkbox';input.checked=!!value;row.append(title);return input
   }
   const peers=toggle('같은 사무실 동료에게 질문 허용',r?.peers)
   const review=toggle('독립 검토와 반려 시 자동 수정',r?.review)
   const approval=toggle('결과마다 대표 승인 후 다음 회차 진행',r?.approval)
   const enabled=toggle('자동 실행 켜기',r?.enabled)
   const carry=toggle('다음 회차의 계획에 직전 완료 결과 참고 (최대 1,200자)',r?.carry)
   const continuous=toggle('상시 자율 · 완료 직후 다음 업무 시작',r?.continuous)
   const mode=choice(field('실행 방식'),[['manual','수동'],['scheduled','일정 간격마다'],['continuous','완료 후 반복']],r?.continuous?'continuous':r?.enabled?'scheduled':'manual','실행 방식')
   enabled.parentNode.hidden=true;continuous.parentNode.hidden=true
   el(box,'small','상시 모드는 완료 직후 반복합니다. 시간대와 횟수는 무인 운영에서 설정하세요. 검토에 별도 PC 직원이 필요해요. 오류나 반려 3회 후에는 확인을 기다려요. PC와 셋톡을 켜 두세요.')
   let account=data.instagram,post,images,reference
   const timing=el(box,'details','','integration')
   timing.open=!!(r?.hours||r?.dailyRuns)
   el(timing,'summary','무인 운영 · 시간대와 하루 실행 횟수')
   const hours=Array.from({length:24},(_,h)=>[h,String(h).padStart(2,'0')+'시'])
   const start=choice(timing,[['','시간 제한 없음'],...hours],r?.hours?.[0]??'','자동 시작 가능 시각')
   const end=choice(timing,hours,r?.hours?.[1]??18,'자동 시작 마감 시각')
   start.onchange=()=>{end.hidden=start.value===''};start.onchange()
   const countLabel=el(timing,'label','하루 자동 시작 횟수 (0은 제한 없음)')
   const dailyRuns=el(countLabel,'input');dailyRuns.type='number';dailyRuns.min=0;dailyRuns.max=1440;dailyRuns.required=true;dailyRuns.value=r?.dailyRuns||0
   el(timing,'small','PC 시간 기준 · 종료 시각은 제외합니다. 22시~06시처럼 자정을 넘겨도 됩니다. 이미 시작한 업무와 수동 실행은 계속됩니다. 조사만 한 회차도 포함합니다.')
   if(r?.runDay===new Date().toDateString())el(timing,'small','오늘 자동으로 시작한 업무 '+r.runs+'회')
   const tools=el(box,'details','','integration')
   tools.hidden=isManagedDevice
   tools.open=!!(r?.research||r?.saveResult)
   el(tools,'summary','실행 도구 · 매회 조사와 결과 저장')
   if(isDesktopPC&&scope===Number(devMode))button(tools,'직원 브라우저 열기',()=>staffWindow(owner,true),'option')
   const sourceMode=choice(tools,[['','조사 안 함'],['web','공개 웹 검색 · 사이트 탐색'],['news','공식 뉴스룸 3곳'],['samsung','삼성전자 뉴스룸'],['apple','Apple 한국 뉴스룸'],['windows','Windows 블로그'],['github','GitHub · 이슈, PR, 검사, 배포'],['docs','개발 문서 자동 탐색']],r?.research?.kind||'','실행 전 조사처')
   const url=el(tools,'input');url.type='url';url.value=r?.research?.start||'';url.placeholder='https://docs.python.org/ko/3/';url.setAttribute('aria-label','공식 문서 시작 주소')
   const query=el(tools,'input');query.value=r?.research?.query||''
   const pages=choice(tools,[[1,'사이트당 1건'],[2,'사이트당 2건'],[3,'사이트당 3건']],r?.research?.pages||1,'사이트당 기사 수')
   const retry=toggle('조사 실패 시 1분, 5분, 15분 뒤 다시 읽기',r?.research?.retry)
   const deep=toggle('다음 목록도 탐색 · 사이트마다 최대 3페이지',r?.research?.deep)
   const changes=toggle('수집한 내용이 같으면 AI 배정 생략 · 마지막 성공 결과와 비교',r?.research?.changes)
   tools.append(deep.parentNode,retry.parentNode,changes.parentNode)
   const plan=()=>({kind:sourceMode.value,start:url.value.trim(),query:query.value,pages:+pages.value,deep:deep.checked,retry:retry.checked,changes:changes.checked})
   const explain=el(tools,'small')
   let previewRevision=0
   const preview=button(tools,'조사 미리보기 · AI 배정 없음',async()=>{
    const rev=++previewRevision
    preview.disabled=true;output.textContent='자료를 읽는 중…'
    try{
     const raw=await localAction('secretary',{op:'preview-research',research:plan()})
     if(rev!==previewRevision)return
     output.textContent=(raw.visits?raw.visits+'페이지 방문 · ':'')+raw.rows.length+'건 확인'+(raw.missing.length?' · 누락 '+raw.missing.join(', '):'')+(raw.truncated?' · 용량 제한으로 일부 생략':'')
     for(const v of raw.rows){
      el(output,'strong',v.title||v.url)
      el(output,'small',v.text.slice(0,270))
      if(v.title)el(output,'small',v.url)
     }
    }catch(e){if(rev===previewRevision)output.textContent=e.message}
    finally{preview.disabled=false}
   },'option')
   const output=el(tools,'div','','readPreview');output.setAttribute('aria-live','polite')
   tools.addEventListener('input',()=>{previewRevision++;output.replaceChildren()})
   const describe=()=>{
    query.hidden=!sourceMode.value
    const github=sourceMode.value==='github'
    const web=sourceMode.value==='web'
    url.hidden=!web&&sourceMode.value!=='docs'
    url.placeholder=web?'선택 · https:// 로 시작하는 공개 페이지':'https://docs.python.org/ko/3/'
    url.setAttribute('aria-label',web?'웹 탐색 시작 주소':'공식 문서 시작 주소')
    deep.parentNode.lastChild.nodeType===3&&(deep.parentNode.lastChild.textContent=web?'추가 탐색 · 최대 9페이지':'다음 목록도 탐색 · 사이트마다 최대 3페이지')
    pages.hidden=deep.parentNode.hidden=query.hidden||github;preview.hidden=changes.parentNode.hidden=retry.parentNode.hidden=query.hidden
    query.placeholder=github?'https://github.com/소유자/저장소/issues/1':'제목에 포함할 단어 (선택)'
    explain.textContent=!sourceMode.value?'저장된 참고 자료만 사용합니다.':(github?'공개 이슈·PR, PR 검사(/pull/번호/checks) 또는 저장소의 /actions 및 /releases 목록 주소를 입력하세요.':'쉼표로 검색어를 구분하세요. Edge 또는 Chrome이 제목에서 일치하는 단어가 많은 순서로 기사를 읽습니다. 개인 로그인은 사용하지 않습니다.')+' 수집 자료가 담당 AI에 전달됩니다. 전체 실패 시 배정을 보류합니다. 자동 게시 및 상시 모드와 함께 사용할 수 없습니다.'
    if(web){
     query.placeholder='검색어 · 예) 노트북 배터리'
     explain.textContent='주소를 비우면 검색어를 DuckDuckGo에 보냅니다. 주소를 넣으면 해당 사이트 안에서만 찾습니다. 최대 5페이지, 추가 탐색 시 9페이지를 읽습니다. 로그인 없이 공개된 글만 수집하며 실행 시 담당 AI에 전달합니다.'
    }else if(!url.hidden){
     query.placeholder='검색어 · 예) asyncio, task'
     explain.textContent='MDN, Python, GitHub Docs, Microsoft Learn, Chrome, Node.js, Oracle, Spring, React 공식 문서에서 검색어를 포함한 링크를 따라갑니다. 기본 4페이지, 추가 탐색 시 8페이지까지 방문합니다. 저장된 로그인은 사용하지 않으며 발췌문이 AI에 전달됩니다.'
    }
   }
   sourceMode.onchange=()=>{url.value='';query.value='';describe()};describe()
   const saveLabel=el(tools,'label','완료 후 직원별 PC 폴더에 텍스트 저장')
   const saveResult=el(saveLabel,'input');saveResult.type='checkbox';saveResult.checked=!!r?.saveResult
   el(tools,'small','완료 또는 대표 확정 시 저장합니다. 파일은 기록을 지운 뒤에도 남습니다.')
   const linkBox=el(box,'details','','integration');linkBox.hidden=isManagedDevice
   {
    el(linkBox,'summary','참고 자료 · 공식 기사 / GitHub / Google Drive')
    const source=choice(linkBox,[['github','GitHub'],['drive','Google Drive'],['article','공식 기사']],scope===1?'github':'article','자료 출처')
    const link=el(linkBox,'input');link.type='url';link.placeholder='파일 공유 링크'
    const token=el(linkBox,'input');token.type='password';token.autocomplete='off';token.placeholder='읽기 토큰 · 공개 GitHub는 생략'
    source.onchange=()=>{token.value='';token.hidden=source.value==='article';link.placeholder=token.hidden?'삼성·Apple 한국 뉴스룸 또는 Windows 블로그 기사 주소':source.value==='github'?'파일, 이슈, PR, Actions 또는 Releases 주소':'파일 또는 폴더 공유 링크'}
    source.onchange()
    el(linkBox,'small','공식 기사, GitHub 파일·이슈·PR 변경 목록·Actions·Releases 또는 Drive 문서·슬라이드·시트 첫 탭·텍스트를 가져와요. 토큰은 저장하지 않아요. 아래 내용은 설정 저장 후 AI에 전달되니 민감한 부분을 지우세요.')
    const note=el(linkBox,'small')
    const picker=el(linkBox,'div')
    el(linkBox,'small','Drive 폴더 링크를 넣으면 최근 50개 중 읽을 수 있는 문서를 선택할 수 있어요. 토큰은 문서를 선택하거나 취소할 때 지웁니다.')
    const loadFile=button(linkBox,'미리보기 가져오기',async()=>{
     loadFile.disabled=true;note.textContent='자료 확인 중…'
     picker.replaceChildren()
     let choosing=false
     try{
      const v=await localAction('secretary',{op:'reference',source:source.value,link:link.value.trim(),token:token.value.trim()})
      if(v.files){
       const list=choice(picker,v.files.map(f=>[f.link,f.name+' · '+String(f.at||'').slice(0,10)]),v.files[0].link,'Drive 문서')
       note.textContent='문서를 선택하세요. 아직 업무에 추가되지 않았어요.'
       button(picker,'선택한 문서 읽기',()=>{link.value=list.value;loadFile.click()},'option')
       button(picker,'선택 취소',()=>{picker.replaceChildren();token.value='';note.textContent='취소했어요.'},'option')
       choosing=true;return
      }
      reference.value=v.text;reference.dispatchEvent(new Event('input'))
      note.textContent=v.more?'앞 8,000자만 가져왔어요.':'가져왔어요. 설정 저장 시 이 사본을 사용해요.'
     }catch(e){note.textContent=e.message}finally{if(!choosing)token.value='';loadFile.disabled=false}
    },'option')
    for(const field of [source,link,token])field.addEventListener('input',()=>picker.replaceChildren())
    reference=el(linkBox,'textarea');reference.maxLength=8000;reference.rows=7;reference.value=r?.reference||'';reference.placeholder='업무에 포함할 자료'
    if(reference.value)linkBox.open=true
   }
   if(scope!==1){
    const linkBox=el(box,'details','','integration');linkBox.hidden=isManagedDevice
    el(linkBox,'summary','Instagram · 사진 자동 게시')
    const note=el(linkBox,'strong')
    const token=el(linkBox,'input');token.type='password';token.autocomplete='off';token.placeholder='Instagram Login 액세스 토큰'
    el(linkBox,'small','게시 권한이 있는 프로 계정 하나를 이 PC에 연결해요. 토큰은 Windows 사용자 계정으로 암호화해요.')
    const connect=button(linkBox,'계정 확인 및 연결',async()=>{
     connect.disabled=true
     try{account=await localAction('secretary',{op:'ig-connect',token:token.value.trim()});post.checked=false;display()}
     catch(e){err(e)}finally{token.value='';connect.disabled=false}
    },'option')
    const remove=button(linkBox,'계정 연결 해제',async()=>{
     if(!await inlineCheck('이 PC의 Instagram 연결을 해제할까요?'))return
     try{await localAction('secretary',{op:'ig-disconnect'});account=null;post.checked=false;display()}catch(e){err(e)}
    },'option')
    images=el(linkBox,'textarea');images.rows=3;images.value=r?.images?.join('\n')||'';images.placeholder='공개 JPG 주소를 한 줄에 하나씩 입력'
    post=toggle('독립 검토 통과 후 Instagram에 자동 게시',r?.post)
    linkBox.append(post.parentNode)
    el(linkBox,'small','최종 텍스트가 그대로 캡션이 돼요. 사진은 직접 검토한 공개 이미지로만 지정하세요. 위에서부터 한 장씩 사용하고 소진 시 멈춰요.')
    function display(){note.textContent=account?'@'+account.name:'미연결';remove.hidden=!account;post.disabled=!account}
    display();linkBox.open=!!r?.post
   }
   function syncMode(){
    enabled.checked=mode.value!=='manual';continuous.checked=mode.value==='continuous'
    interval.closest('label').hidden=mode.value!=='scheduled';interval.disabled=mode.value!=='scheduled'
    approval.disabled=!!post?.checked
    if(approval.disabled)approval.checked=false
    review.disabled=continuous.checked||!!post?.checked
    if(review.disabled)review.checked=true
   }
   mode.onchange=syncMode;if(post)post.onchange=syncMode;syncMode()
   const save=async ()=>{
    if(!dailyRuns.checkValidity()||start.value!==''&&start.value===end.value){
     timing.open=true;dailyRuns.focus();err(Error('시작과 마감 시각은 다르게, 횟수는 0~1440 사이 정수로 입력하세요.'));return
    }
    if(!goal.value.trim()){goal.focus();err(Error('업무 목표를 입력하세요.'));return}
    if(sourceMode.value&&(post?.checked||continuous.checked)){
     sourceMode.focus();err(Error('조사는 수동 또는 간격 실행만 가능해요. 상시 모드와 자동 게시를 꺼 주세요.'));return
    }
    if(continuous.checked&&!await inlineCheck('설정한 시간과 횟수 안에서 다음 업무를 반복하며 구독 사용량이 발생해요. 켤까요?'))return
    if(post?.checked&&!await inlineCheck('@'+account.name+'에 검토 통과 후 추가 승인 없이 사진과 캡션을 게시할까요?'))return
    run({...ref,op:'individual-save',dailyRuns:+dailyRuns.value,hours:start.value===''?null:[+start.value,+end.value],planner:planner.value,model:model.value,goal:goal.value,criteria:criteria.value,minutes:+interval.value,peers:peers.checked,enabled:enabled.checked,continuous:continuous.checked,approval:approval.checked,review:review.checked,reference:reference?.value,research:sourceMode.value?plan():null,carry:carry.checked,saveResult:saveResult.checked,post:!!post?.checked,accountId:account?.id,images:images?.value},fresh=>individual(fresh,scope,owner,'저장했어요. 다음 실행부터 적용돼요.'))
   }
   function group(title,...items){
    const section=el(box,'section','','setupGroup')
    const nodes=items.map(i=>i.closest('label')||i)
    box.insertBefore(section,nodes[0])
    el(section,'strong',title)
    section.append(...nodes)
   }
   group('담당자',spaces,employee,planner,models)
   group('업무 내용',goal,criteria)
   group('협업과 승인',peers,review,approval,carry)
   group('실행 일정',interval,mode,mode.parentNode.nextElementSibling);interval.closest('label').before(mode.closest('label'))
   const actions=el(box,'div','','saveRule')
   const hint=el(actions,'small');hint.setAttribute('aria-live','polite')
   function describeMode(){
    hint.textContent=a.name+' · '+(continuous.checked?'상시 반복':enabled.checked?interval.selectedOptions[0].text+'마다 실행':'수동 실행')+(post?.checked?' · 자동 게시':approval.checked?' · 승인 필요':'')
   }
   box.addEventListener('change',describeMode);describeMode()
   button(actions,'설정 저장',save,'primary full')
   if(r){
    const launch=button(actions,'저장한 설정으로 지금 실행',()=>run({...ref,op:'individual-run'},fresh=>{selected=fresh.individual.find(x=>x.scope===scope&&x.owner===owner).lastJob;modal.close()}),'option')
    for(const input of box.querySelectorAll('textarea,select,input'))input.addEventListener('input',()=>{launch.disabled=true})
   }
  }
  if(r&&isDesktopPC)button(box,'설정 삭제',async ()=>{if(await inlineCheck('자동 실행과 진행 업무를 중지하고 설정을 삭제할까요? 업무 기록은 유지됩니다.'))refreshRule('individual-delete')},'option')
  if(box.querySelector('.saveRule'))box.append(box.querySelector('.saveRule'))
  modal.scrollTop=0
 }
 let updateSummary=()=>{},openOptions=()=>{},resetOptions=()=>{}
 function init(){
  const pane=document.createElement('div');pane.id='deskPane';pane.hidden=true
  $('roomThread').after(pane)
  const head=el(pane,'div','','deskRow')
  el(head,'strong','비서실').id='deskHead'
  button(head,'업무 현황',list).id='deskIndex'



  const feed=el(pane,'div');feed.id='deskFeed';feed.setAttribute('aria-live','polite')
  const foot=el(pane,'div','','deskFoot')
  const picked=button(foot,'',()=>manage());picked.id='deskSelected';picked.hidden=true
  const notice=el(foot,'small');notice.id='deskNotice';notice.setAttribute('role','alert')
  const opts=el(pane,'section');opts.id='deskOptions';opts.hidden=true
  const tier=el(opts,'label','자동 모델 배정 · 요약은 경량, 코드·검수는 상위 모델 우선')
  const autoTier=el(tier,'input');autoTier.type='checkbox';autoTier.id='autoTier680'
  const closeOptions=()=>{opts.hidden=true;feed.hidden=foot.hidden=false;$('deskText').focus()}
  const top=el(opts,'div','','deskRow')
  el(top,'strong','이번 요청 설정')
  button(top,'입력으로 돌아가기',closeOptions,'primary')
  el(opts,'small','특별한 조건이 없다면 그대로 두세요. 설정은 입력 중인 요청에만 적용됩니다.')
  const custom=button(foot,'',()=>editOptions(),'option');custom.id='deskCustom';custom.hidden=true
  function editOptions(){feed.hidden=foot.hidden=true;opts.hidden=false;opts.scrollTop=0}
  openOptions=editOptions
  const summary=el(opts,'div')
  const hint=el(summary,'span');hint.id='deskHint'

  const tools=el(opts,'div','','deskRow')

  resetOptions=()=>{scope.value=String(Number(devMode));$('deskCriteria').value=$('deskMust').value='';useSkills([],0);defaults()}
  button(tools,'기본값으로 복원',resetOptions)
  const settings=el(opts,'details');settings.id='deskAdvanced'
  el(settings,'summary','배정 방식 · 호출 한도 · 결과 형식')
  button(tools,'스킬',()=>manage()).id='deskSkills'
  const row=el(opts,'div','','deskRow')
  const scope=choice(row,[[0,'기본 사무실'],[1,'개발 사무실'],[2,'두 사무실']],Number(devMode),'업무 대상');scope.id='deskScope'
  if(officeId){scope.options[0].disabled=scope.options[2].disabled=true;scope.hidden=true}
  const grid=el(settings,'div','','deskRow')
  choice(grid,[[2,'최대 2회'],[8,'최대 8회'],[12,'최대 12회']],8,'호출 한도').id='deskCap'
  choice(grid,[[0,'검토 생략'],[1,'독립 검수'],[2,'다른 모델 필수']],1,'독립 검토').id='deskReview'
  const auto=el(settings,'div','','deskRow')
  for(const [id,title] of [['deskAssist','사전 협업'],['deskMerge','비서실장 통합']]){
   const cb=el(el(auto,'label',title),'input');cb.id=id;cb.type='checkbox'
  }
  const fields=el(opts,'div','','deskFields')
  for(const [id,title,example,limit] of [['deskCriteria','합격 기준','예) 근거와 예외를 포함',600],['deskMust','필수 문구','한 줄에 하나씩 입력',300]]){
   const label=el(fields,'label',title)
   const field=el(label,'textarea');field.id=id;field.placeholder=example;field.rows=2;field.maxLength=limit
  }
  choice(grid,[['text','자유 형식'],['json','JSON 객체 검사']],'text','결과 형식').id='deskFormat'
  el(settings,'small','통합 시 기준은 최종본에 적용해요. 사전 협업은 인원과 한도가 허용할 때만 진행해요. 독립 검수에는 별도 CLI 직원이 필요해요.')
  const plan=el(el(auto,'label','실장이 배정 '),'input');plan.type='checkbox';plan.id='deskPlan'
  opts.append(settings)
  const review=$('deskReview'),cap=$('deskCap'),merge=$('deskMerge')
  row.append(review)
  let manual=false,saving=false,savedAttempt
  function update(){
   const groups=(current?.people||[]).filter((_,i)=>+scope.value===2||+scope.value===i)
   const staff=groups.flatMap(p=>p.staff).filter(a=>isPCStaff(a.provider)&&a.model)
   const ready=new Set(staff.filter(a=>a.online).map(a=>a.id)).size
   const office=officeId?state.title:scope.selectedOptions[0].text
   const extra=[$('deskAssist').checked&&'협업',merge.checked&&'통합',$('deskFormat').value==='json'&&'JSON',($('deskCriteria').value.trim()||$('deskMust').value.trim())&&'조건 있음'].filter(Boolean)
   const text=[office,manual?'직접 설정':'자동 배정',review.selectedOptions[0].text,cap.selectedOptions[0].text,...extra].join(' · ')
   if(hint.textContent!==text)hint.textContent=text
   hint.title=ready+'명 연결'
   custom.hidden=!manual&&!extra.length&&+scope.value===Number(devMode)
   if(!custom.hidden)custom.textContent='이번 요청 · '+text
   const minimum=((+scope.value===2?2:1)+Number(merge.checked))*(review.value==='0'?1:2)+Number(plan.checked)
   cap.options[0].disabled=minimum>2
   $('deskSave').hidden=+scope.value!==Number(devMode)
   const warning=minimum>+cap.value?'현재 한도로 실행할 수 없습니다. 배정 방식이나 호출 한도를 변경하세요.':current&&!ready?'연결된 직원이 없어 실행 요청은 대기합니다.':''
   $('deskWarning').textContent=warning
   $('deskSend').disabled=minimum>+cap.value||saving
  }
  function defaults(){
   const space=+scope.value
   const group=current?.people.filter((p,i)=>space===2||i===space)||[]
   const eligible=a=>a.model&&isPCStaff(a.provider)
   plan.checked=!!current?.people.some((p,i)=>(space===2||i===space)&&p.staff.some(a=>eligible(a)&&a.id===(current.chiefs?.[i]||current.chief)))
   review.value=group.length&&group.every(p=>p.staff.filter(eligible).length>1)?'1':'0'
   merge.checked=space===2&&plan.checked
   cap.value=space===2?'12':'8'
   $('deskAssist').checked=false
   $('deskFormat').value='text'
   manual=false
   update()
  }
  scope.onchange=defaults
  opts.onchange=e=>{if(e.target!==scope&&e.target.matches('select,input'))manual=true;update()}
  fields.oninput=update
  el(foot,'small').id='deskWarning'
  button(opts,'입력으로 돌아가기',closeOptions,'primary full')
  const actions=el(foot,'div','','deskRow deskActions')
  const compose=el(foot,'div','','deskRow deskCompose')
  const area=el(compose,'textarea');area.id='deskText';area.maxLength=1200;area.rows=2;area.placeholder='초안이나 분석을 맡겨보세요'
  area.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();submit()}}
  area.setAttribute('aria-label','AI에 맡길 업무')
  el(foot,'small','Ctrl/⌘ + Enter로 AI 실행 · Shift + Enter로 줄바꿈')
  area.placeholder=devMode?'예) 로그인 오류를 재현하는 방법을 정리해 줘':'예) 이번 주 블로그 글감 3개를 추천해 줘'
  foot.append(actions)
  const receipt=el(foot,'div','','deskReceipt')
  const save=button(actions,'할 일로 저장',async()=>{
   if(saving||busy||+scope.value!==Number(devMode))return
   const text=area.value.trim()
   if(!text){area.focus();return}
   if(savedAttempt?.text!==text)savedAttempt={text,requestId:crypto.randomUUID()}
   const payload=savedAttempt
   saving=true;save.disabled=true;update()
   notice.textContent='';receipt.replaceChildren()
   try{
    await boardPost({action:'new',...payload,project:'일반 업무',level:workAreas.includes(1)?1:workAreas[0],assignee:'',reviewer:'',priority:false})
    if(area.value.trim()===text){area.value='';resetOptions()}
    savedAttempt=null
    el(receipt,'span','보드에 저장했어요. AI는 실행하지 않았어요.')
    button(receipt,'열기',()=>detail(payload.requestId),'option')
   }catch(e){notice.textContent=e.message||'저장 여부를 확인해 주세요.'}
   finally{saving=false;save.disabled=false;update()}
  },'option')
  area.addEventListener('input',()=>receipt.replaceChildren())
  save.id='deskSave';save.title='AI 호출 없이 보드에 기록'
  button(actions,'AI에 맡기기',submit,'primary').id='deskSend'
  update()
  let roster=''
  updateSummary=()=>{
   const key=JSON.stringify([current.chiefs,current.chief,current.people.map(p=>p.staff.map(a=>[a.id,a.provider,a.model]))])
   if(roster!==key&&!manual)defaults();else update()
   roster=key
  }
 }
 const category=j=>j.closed?'종료':j.status==='결과 확인'?'결재 대기':j.pause||j.tasks.some(t=>t.problem||/필요|접속 대기|출근 대기/.test(t.wait))?'확인 필요':'진행 중'
 const rank=j=>['확인 필요','결재 대기','진행 중','종료'].indexOf(category(j))
 function list(initial='전체'){
  show(initial==='확인 필요'?'확인 필요':'업무 현황','<div id="deskList"></div>')
  const box=$('deskList')
  const u=current.usage
  if(u){
   const panel=el(box,'details','','usagePanel')
   el(panel,'summary','오늘 전체 배정 '+u.used+'회 · '+(u.limit?'한도 '+u.limit+'회':'한도 없음'))
   el(panel,'p','비서실·개별 자동화·프로젝트·토론·유지보수의 요청 횟수입니다. 실패한 호출도 포함하며 PC 자정에 초기화합니다. 재배정도 포함하며 실제 결제액이나 구독 잔량과 다릅니다. 일반 채팅과 다른 사무실 DB의 사용량은 제외됩니다.')
   const trend=el(panel,'div','','trend')
   const period=choice(trend,[[7,'최근 7일'],[30,'최근 30일']],7,'배정 추이 기간')
   const total=el(trend,'strong'),bars=el(trend,'div')
   period.onchange=()=>{
    const [y,m,d]=u.day.split('-').map(Number)
    const days=Array.from({length:+period.value},(_,i)=>{
     const date=new Date(y,m-1,d-period.value+1+i)
     const day=[date.getFullYear(),date.getMonth()+1,date.getDate()].join('-')
     return day===u.day?u:u.history?.find(x=>x.day===day)||{day,used:0}
    })
    total.textContent='기록된 배정 '+days.reduce((s,v)=>s+v.used,0)+'회'
    bars.replaceChildren()
    const max=Math.max(1,...days.map(v=>v.used))
    for(const v of days){
     const bar=el(bars,'span')
     bar.style.height=Math.max(3,100*v.used/max)+'%'
     bar.title=v.day+' · '+v.used+'회'
     bar.setAttribute('aria-label',bar.title);bar.setAttribute('role','img')
    }
   }
   period.onchange()
   el(panel,'small','왼쪽부터 날짜순 · 마지막 막대는 오늘입니다. 기록이 없는 날은 0으로 표시합니다.')
   const breakdown=el(panel,'div')
   if(u.rows.length)button(panel,'오늘 직원·모델별 내역',()=>{
    breakdown.hidden=!breakdown.hidden
   },'option')
   breakdown.hidden=true
   const channels=new Map()
   for(const r of u.rows){
    const key=r.channel||'비서실·자동화'
    channels.set(key,(channels.get(key)||0)+r.count)
   }
   if(channels.size)el(panel,'p',[...channels].map(([k,n])=>k+' '+n+'회').join(' · '))
   for(const r of u.rows)el(breakdown,'p',(r.channel||'비서실·자동화')+' · '+current.people[r.space].name+' · '+r.name+' · '+r.model+' · '+r.count+'회')
   const warn=(name,n,limit)=>{
    if(limit&&n>=0.8*limit)el(box,'small',name+' · '+(n>=limit?'한도 도달':'남은 배정 '+(limit-n)+'회'),'limitAlert')
   }
   warn('비서실',u.used,u.limit)
   for(const cap of u.models||[])warn(cap.model,u.rows.filter(x=>x.model===cap.model).reduce((n,x)=>n+x.count,0),cap.limit)
   for(const c of u.caps||[]){
    const rows=u.rows.filter(x=>x.space===c.space&&x.id===c.id)
    if(rows.length)warn(rows[0].name,rows.reduce((s,x)=>s+x.count,0),c.limit)
   }
   if(!isManagedDevice){
    const people=current.people.flatMap((p,space)=>p.staff.map(a=>({space,owner:a.id,label:p.name+' · '+a.name})))
    const models=new Set([...u.rows,...(u.models||[]),...current.people.flatMap(p=>p.staff.flatMap(a=>[a,...(a.options||[])]))].map(x=>x.model?.toLowerCase()).filter(Boolean))
    for(const model of models)people.push({model,label:'모델 전체 · '+model})
    const scope=choice(panel,[['','전체 · 프로젝트와 토론 포함'],...people.map((a,i)=>[i,a.label])],'','한도 대상')
    const target=()=>people[scope.value]
    const saved=()=>target()?.model?u.models?.find(x=>x.model===target().model)?.limit||0:target()?u.caps?.find(x=>x.id===target().owner&&x.space===target().space)?.limit||0:u.limit
    const input=el(panel,'input');input.type='number';input.min=0;input.max=10000;input.value=u.limit
    const remaining=el(panel,'strong')
    scope.onchange=()=>{
     input.value=saved()
     const a=target(),used=a?u.rows.filter(x=>a.model?x.model===a.model:x.space===a.space&&x.id===a.owner).reduce((s,x)=>s+x.count,0):u.used
     remaining.textContent='오늘 '+used+'회 배정 · '+(saved()?'잔여 '+Math.max(0,saved()-used)+'회':'한도 없음')
    }
    scope.onchange()
    input.setAttribute('aria-label','하루 배정 한도')
    el(panel,'small','0은 제한 없음 · 한도에 도달하면 새 배정은 대기하며 프로젝트·토론·유지보수는 중단될 수 있습니다.')
    const note=el(panel,'p')
    button(panel,'한도 저장',async()=>{
     if(!input.value||!input.checkValidity()){note.textContent='0~10,000 정수를 입력하세요.';return}
     try{current=await localAction('secretary',{op:target()?.model?'model-limit':target()?'employee-limit':'daily-limit',...target(),limit:Number(input.value),previous:saved()});list()}
     catch(e){note.textContent=e.message}
    },'option')
   }
  }
  const search=el(box,'input');search.type='search';search.placeholder='업무, 담당자, 사무실 검색'
  const bar=el(box,'div','','jobFilters'),rows=el(box,'div')
  el(box,'small','비서실 집계 · '+current.people.map(p=>p.name).join(' + '))
  const filters=['전체','확인 필요','결재 대기','진행 중','종료']
  let selectedFilter=filters.includes(initial)?initial:'전체'
  const paintList=()=>{
   const jobs=current.jobs.filter(j=>[j.card?.project,j.goal,j.ownerName,...j.spaces.map(i=>current.people[i].name),...j.tasks.flatMap(t=>[t.goal,t.call?.name,t.problem,t.wait,...t.history.map(h=>h.name)])].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))
   rows.replaceChildren()
   for(const [i,b] of [...bar.children].entries()){
    const f=filters[i]
    b.textContent=f+' '+jobs.filter(j=>!i||category(j)===f).length
    b.setAttribute('aria-pressed',String(f===selectedFilter))
   }
   for(const j of jobs.sort((a,b)=>rank(a)-rank(b)||Number(!!b.high)-Number(!!a.high)||b.at-a.at)){
    if(selectedFilter!=='전체'&&category(j)!==selectedFilter)continue
    const b=button(rows,'',()=>{if(j.card&&state.cards.some(x=>x.id===j.card.id))return detail(j.card.id);selected=j.id;last='';modal.close();paint(true,current)},'roomRow')
    const t=j.tasks.find(t=>t.problem)||j.tasks.find(t=>t.wait)||j.tasks.find(t=>t.call)
    el(b,'strong',(j.high?'긴급 · ':'')+(j.card?j.card.project+' · ':'')+j.goal.slice(0,70))
    el(b,'small',j.spaces.map(i=>current.people[i].name).join(' · ')+' · '+j.status+' · '+j.tasks.filter(t=>t.phase===5).length+'/'+j.tasks.length+' 완료')
    if(t&&!j.closed)el(b,'small',t.problem||t.wait||t.call?.name)
   }
   if(!rows.childElementCount)el(rows,'p','표시할 업무가 없어요.')
  }
  for(const f of filters)button(bar,f,()=>{selectedFilter=f;paintList()})
  search.oninput=paintList;paintList()
  el(box,'small','진행 중인 업무와 최근 기록 최대 35건')
 }
 function modify(j,i,op){
  const t=j.tasks[i]
  show(op==='assign'?'담당자 선택':'수정 요청','<div id="deskChange"></div>')
  const box=$('deskChange')
  const value=op==='assign'?choice(box,current.people[t.space].staff.filter(a=>t.phase!==3||!t.authors.includes(a.id)&&(!j.isolate||isPCStaff(a.provider)&&a.model)&&(!j.strict||a.model&&t.model&&a.model!==t.model)).map(a=>[a.id,a.name+' · '+a.role]),'','담당자'):el(box,'textarea')
  if(op==='assign')value.selectedIndex=0
  else{value.maxLength=700;value.rows=4;el(box,'small','이 결과를 사용한 후속 단계도 다시 진행해요.')}
  button(box,'적용',()=>run({op,id:j.id,index:i,rev:j.rev,person:value.value,text:value.value},()=>modal.close()),'primary full')
 }
 function draw(feed,j){
  const act=(op,index)=>run({op,id:j.id,rev:j.rev,index})
  const card=el(feed,'article','','deskCard')
  el(card,'small',(j.high?'긴급 · ':'')+j.status+' · '+j.used+'/'+j.cap+'회 배정')
  el(card,'strong',j.goal)
  if(j.card){
   el(card,'p',current.people[j.scope].name+' / '+levels[j.card.level]+' / '+j.card.project)
   const c=state.cards.find(x=>x.id===j.card.id)
   if(c)button(card,'업무 카드 열기',async()=>{await refresh();detail(c.id)},'primary')
   else el(card,'small','보드에서 정리한 업무')
   if(!c)for(const t of j.tasks)el(card,'p',[t.result,t.review].filter(Boolean).join(' · '))
   return
  }
  if(j.post)el(card,'small',j.post.media?'Instagram 게시 ID · '+j.post.media:j.closed||'Instagram · 검토 후 게시')
  if(j.harness||j.checklist)el(card,'small','사내 기준 적용 · 버전 '+(j.policyVersion||1))
  if(j.source)el(card,'small',(j.individual?'개별 · '+j.ownerName:j.source==='repeat'?'반복 업무':'팀 채팅')+' · '+current.people[j.spaces[0]].name)
  if(j.skills?.length){
   const info=el(card,'details')
   el(info,'summary',j.skills.map(s=>s.name).join(' + '))
   for(const s of j.skills)el(info,'small',s.name+' · '+s.criteria)
  }
  if(j.plan)el(card,'small',j.plan.name+(j.plan.config?' · '+j.plan.config.model:'')+' · '+j.tasks.length+'개 업무로 분배')
  if(j.criteria||j.must||j.format==='json'||j.strict){
   const rules=el(card,'details');rules.dataset.item='rules'
   el(rules,'summary','합격 기준'+(j.review?' · 독립 검수':''))
   el(rules,'p',[j.criteria||'지시 내용 충족',j.checklist,j.must&&'필수 문구 · '+j.must,j.format==='json'&&'JSON 객체',j.strict&&'다른 모델 필수',j.review&&'한도 내 자동 수정 최대 3회'].filter(Boolean).join('\n'))
  }
  if(j.pause)el(card,'small','새 배정을 멈췄어요. 시작된 요청은 응답을 기다려요.')
  const finished=j.tasks.filter(t=>t.phase===5).length
  const bar=el(card,'progress');bar.max=j.tasks.length;bar.value=finished
  const next=j.tasks.find(t=>t.problem||t.wait)
  el(card,'p',j.closed==='취소'?'새 호출을 중단했어요. 전달된 요청은 끝날 수 있어요.':finished===j.tasks.length?'결과 '+finished+'건 준비됨 · '+(j.review?'검토 완료':'검토 생략'):finished+'/'+j.tasks.length+' 완료'+(next?' · '+(next.problem||next.wait):''))
  if(isDesktopPC&&j.analysis&&['결과 확인','확정'].includes(j.status)&&j.spaces[0]===Number(devMode))button(card,'후속 업무 배정',()=>coordinate(j),'primary full')
  if(finished&&isDesktopPC)button(card,'완료 결과 저장 · '+finished+'건',()=>{
   const parts=[j.goal,j.status,new Date(j.at).toLocaleString('ko-KR')]
   j.tasks.forEach((t,i)=>{
    if(t.phase===5)parts.push([(i+1)+'. '+t.goal,t.result,t.review&&'검토 의견 · '+t.review].filter(Boolean).join('\n'))
   })
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob(['\uFEFF',parts.join('\n\n')],{type:'text/plain;charset=utf-8'}))
   link.download='SetTalk-results-'+j.at+'.txt'
   document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  },'option')
  if(j.evidence){
   const refs=el(card,'details')
   el(refs,'summary','조사 출처 '+j.evidence.urls.length+'건 · '+new Date(j.evidence.at).toLocaleString('ko-KR'))
   for(const [i,url] of j.evidence.urls.entries()){
    if(j.evidence.titles?.[i])el(refs,'strong',j.evidence.titles[i])
    el(refs,'p',url).style.overflowWrap='anywhere'
   }
   if(j.evidence.truncated)el(refs,'small','자료 크기 제한으로 일부 기사를 제외했어요.')
   if(j.evidence.missing.length)el(refs,'p','누락 · '+j.evidence.missing.join(', '))
  }
  if(j.individual&&isDesktopPC&&j.scope===Number(devMode)&&['실행 완료','확정','Instagram 게시 완료'].includes(j.closed)){
   const files=el(card,'details')
   el(files,'summary',j.saveError?'PC 저장 실패 · 다시 저장':j.savedFile?'저장 위치 · Drive로 보내기':'결과 파일 · PC / Google Drive')
   const note=el(files,'p',j.savedFile||j.saveError||'');note.style.overflowWrap='anywhere'
   if(!j.savedFile)button(files,'PC 폴더에 저장',async()=>{
    try{await localAction('secretary',{op:'result-file',id:j.id,retry:true});note.textContent='저장했습니다. 업무를 다시 열면 위치를 확인할 수 있어요.'}
    catch(e){note.textContent=e.message}
   })
   const token=el(files,'input');token.type='password';token.autocomplete='off';token.placeholder='Drive 쓰기용 OAuth 토큰 · 저장 안 함'
   const folder=el(files,'input');folder.type='url';folder.placeholder='Drive 대상 폴더 링크 · 생략하면 기본 위치'
   const upload=button(files,'Drive에 사본 만들기',async()=>{
    if(!token.value.trim()||!await inlineCheck(j.goal+'\n완료 결과와 검토 의견, 출처를 Google Drive '+(folder.value.trim()||'기본 위치')+'에 텍스트로 저장할까요? 다시 보내면 사본이 추가됩니다.'))return
    upload.disabled=true
    try{
     const {url}=await localAction('secretary',{op:'result-file',id:j.id,token:token.value.trim(),folder:folder.value.trim(),confirm:true})
     el(files,'p','Drive 파일 검증 완료 · '+url).style.overflowWrap='anywhere'
    }catch(e){note.textContent=e.message+' · 재시도 전 Drive에서 파일을 확인하세요.';upload.disabled=false}
    finally{token.value=''}
   })
  }
  if(j.parent)el(card,'small','비서실장 분석에서 배정된 업무')
  const linked=j.analysis&&current.jobs.filter(x=>!x.closed&&x.parent===j.id)
  if(isDesktopPC&&j.closed==='확정'&&j.spaces?.includes(Number(devMode)))resultActions680(card,j.id)
  if(linked?.length)el(card,'small','후속 업무 '+linked.length+'건 진행 중 · 원본을 수정하거나 중지하려면 후속 업무를 먼저 확정하거나 중지하세요.')
  if(j.individual&&!j.closed&&current.individual?.some(r=>r.lastJob===j.id&&r.hold)){
   el(card,'p',j.approval&&j.status==='결과 확인'?'대표가 결과를 확정하면 다음 회차가 진행돼요.':'예약 보류 · 문제 단계를 재시도하거나 일시 정지를 해제하면 예약이 재개됩니다.','deskWarn')
   if(isDesktopPC&&!j.post&&!j.pause&&!j.tasks.some(t=>t.call)&&j.tasks.some(t=>t.problem))
    button(card,'이번 회차 건너뛰기',async ()=>{if(await inlineCheck('현재 회차만 종료하고 설정한 간격 뒤 다음 회차를 시작할까요?'))act('skip-run')},'option')
  }
  if(!j.closed){
   const actions=el(card,'div','','deskRow')
   if(j.status==='결과 확인')button(actions,'결과 확정',async ()=>{if(await inlineCheck(j.approval?'결과를 확정하고 설정된 일정에 따라 다음 회차를 진행할까요?':'결과를 확정할까요? 외부 전송은 별도입니다.'))act('accept')},'primary')
   else{
    button(actions,j.pause?'재개':'일시 정지',()=>act('pause'))
    button(actions,j.high?'긴급 해제':'긴급',()=>act('priority'))
   }
   if(!linked?.length)button(actions,'남은 업무 취소',async ()=>{if(await inlineCheck('남은 업무를 취소할까요? 전달된 요청은 사용량이 발생할 수 있어요.'))act('cancel')})
  }
  for(const [i,t] of j.tasks.entries()){
   const box=el(feed,'article','','deskCard')
   el(box,'small',(t.final?'최종 통합':current.people[t.space].name)+' · '+phases[t.phase]+(t.rounds?' · 자동 수정 '+t.rounds+'/3':'')+(t.deps.length?' · '+t.deps.map(n=>n+1).join(', ')+'번 결과 사용':''))
   if(j.tasks.length>1||t.goal!==j.goal)el(box,'strong',(i+1)+'. '+t.goal)
   if(Number.isFinite(t.call?.started)&&t.call.started>0){
    const clock=el(box,'small','','elapsed'),start=t.call.started
    const tick=()=>{
     if(!clock.isConnected)return
     const sec=Math.max(0,Math.floor((Date.now()-start)/1000))
     clock.textContent=[Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':')+' 경과'
     setTimeout(tick,1000)
    }
    queueMicrotask(tick)
   }
   if(t.call)el(box,'p',t.call.name+(t.call.applied?' · '+t.call.applied+' 적용':'')+' · '+(t.call.started?'작성 중':t.call.received?'수신':'전달 대기'))
   if(!j.closed&&(t.problem||t.wait))el(box,'p',t.problem||t.wait,'deskWarn')
   if(j.individual&&t.recoveries)el(box,'small','미수신 자동 복구 '+t.recoveries+'/2회'+(!j.closed&&t.retryAt?' · '+new Date(t.retryAt).toLocaleTimeString('ko-KR')+' 이후 재연결 대기':''))
   if(t.result){
    if(t.phase===5&&t.result.length<=700){
     el(box,'p',t.result,'deskAnswer')
     if(t.review)el(box,'p','검토 의견 · '+t.review,'deskAnswer')
    }else{
     if(t.phase===5)el(box,'p',t.result.slice(0,150)+'…')
     const sec=el(box,'details');sec.dataset.item='r'+i
     el(sec,'summary',t.phase===5?'전체 결과 보기':'작성 중인 결과 보기');el(sec,'p',t.result,'deskAnswer')
     if(t.review)el(sec,'p',t.review)
    }
   }
   if(t.history.length){
    const log=el(box,'details');log.dataset.item='h'+i;el(log,'summary','대화 '+t.history.length+'건')
    for(const m of t.history){el(log,'small',m.name+' · '+m.stage+(m.applied?' · '+m.applied+' 적용':'')+' · '+new Date(m.at).toLocaleTimeString('ko-KR'));el(log,'p',m.text)}
   }
   if(!j.closed&&!t.call&&!j.pause){
    const row=el(box,'div','','deskRow')
    if(t.phase===0)button(row,'간편 분배',()=>act('simple',i))
    if(t.problem&&!t.escalated)button(row,'재시도',async ()=>{if(await inlineCheck(j.individual?'이전 응답을 확인했나요? '+j.cap+'회 한도 안에서 재시도해요.':'이전 응답을 확인했나요? 필요하면 호출 한도를 최대 2회 늘려 재시도해요.'))act('retry',i)})
    if(!j.individual&&!t.escalated&&[1,3].includes(t.phase))button(row,'담당 지정',()=>modify(j,i,'assign'))
    if(t.result&&!linked?.length)button(row,'수정 요청',()=>modify(j,i,'revise'))
   }
  }
 }
 function paint(open,data){
  if(!$('deskPane'))init()
  $('deskPane').hidden=!open
  if(!open){showing=false;if($('deskOptions')){$('deskOptions').hidden=true;$('deskFeed').hidden=$('deskText').closest('.deskFoot').hidden=false}return}
  if(!canManage){
   if(!showing){$('deskPane').textContent='비서실 확인 중';api('desk-summary').then(x=>$('deskPane').textContent='기본 사무실 미확정 업무 '+x.count+'건 · 상세 내역은 PC에서 확인하세요.').catch(()=>$('deskPane').textContent='비서실은 PC에서 열어 주세요.')}
   showing=true;return
  }
  showing=true
  if(!data){$('deskNotice').textContent='비서실 연결 중…';$('deskPane').inert=true;return}
  $('deskPane').inert=false
  if($('deskNotice').textContent==='비서실 연결 중…'||data.error)$('deskNotice').textContent=data.error||''
  current=data
  data.people.forEach((p,i)=>$('deskScope').options[i].text=p.name)
  updateSummary()
  const needs=data.jobs.filter(j=>rank(j)<2).length
  $('deskIndex').textContent=needs?'업무 현황 · '+needs+'건 확인':'업무 현황'
  const j=selected==='compose'?null:data.jobs.find(j=>j.id===selected)||[...data.jobs].sort((a,b)=>rank(a)-rank(b))[0]
  const stamp=[j?.id,j?.rev,...data.jobs.filter(x=>x.parent===j?.id&&!x.closed).map(x=>x.id),...data.people.map(p=>p.name),data.chief,...(data.chiefs||[]),...data.people.flatMap(p=>p.staff.map(a=>a.id+a.name))].join('|')
  if(stamp===last)return
  const feed=$('deskFeed'),same=selected===j?.id,pos=same?feed.scrollTop:0
  const expanded=new Set(same?[...feed.querySelectorAll('details[open]')].map(d=>d.dataset.item):[])
  selected=j?.id||(selected==='compose'?'compose':'');last=stamp
  $('deskHead').textContent=state.title+' · 비서실'
  feed.replaceChildren()
  if(j)draw(feed,j)
  else{
   const intro=el(feed,'div','','deskIntro')
   el(intro,'strong','무엇을 맡길까요?')
   el(intro,'p','할 일을 한 줄로 적어 주세요. AI에 맡기면 담당자를 정하고 결과를 여기서 보여 드려요.')
  }
  for(const s of feed.querySelectorAll('details'))if(expanded.has(s.dataset.item))s.open=true
  feed.scrollTop=pos
  if(feed.dataset.selection!==(selected||''))officeMotion.enter(feed,16,0)
  feed.dataset.selection=selected||''
 }
 return {paint,manage,individual,policy,brief,memories,configure(key,data){
  paint(true,data)
  if(key==='options')openOptions()
  if(key==='list')list()
  if(key==='attention')list('확인 필요')
  if(key==='individual')individual(data)
  if(key==='repeat'&&isDesktopPC)repeat(data)
  if(key==='settings'&&isDesktopPC)settings()
 },select(id){
  selected=id;last=''
  if($('deskOptions')){$('deskOptions').hidden=true;$('deskFeed').hidden=$('deskText').closest('.deskFoot').hidden=false}
 }}
})()
