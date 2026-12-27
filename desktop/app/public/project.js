function openProjectDesk(seed=''){
 show('프로젝트 코드',`<section id="desk">
 <style>
 #modal:has(#desk){width:min(840px,94vw);max-width:94vw}#desk{font-size:14px;line-height:1.55}
 #desk pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#eff4fa;color:#152e49;padding:12px;border-radius:12px;max-height:320px;overflow:auto}
 #desk label{display:block;margin:6px 0}#desk input[type=checkbox]{width:auto;margin-right:8px}
 #desk input:not([type=checkbox]),#desk textarea,#desk select{display:block;width:100%;box-sizing:border-box}
 #desk details{margin:10px 0}#desk summary{cursor:pointer;font-weight:650}
 #desk .files{max-height:175px;overflow:auto;padding:8px;border:1px solid #9db3cc;border-radius:12px}
 #desk output{color:#b43228;white-space:pre-wrap}#desk button{margin:5px 0}
 </style>
 <output role="alert"></output><div id="runInfo"></div>
 <details id="newWork"><summary>새 작업</summary>
 <h3>1. 요청과 파일 범위</h3><label>수정 요청<textarea id="codeGoal" rows="3" maxlength="2500" placeholder="예) 빈 배열의 합계는 0으로 반환하도록 수정해 줘."></textarea></label><label>프로젝트 폴더 경로<input id="rootPath" placeholder="C:&#92;Projects&#92;my-app"></label>
 <select id="recentRoot" aria-label="최근 프로젝트"><option value="">최근 프로젝트</option></select>
 <button id="chooseRoot" class="option">폴더 선택</button>
 <button class="option" id="scanRoot">파일 목록 불러오기</button>

 <label>새 파일 · 기존 폴더에 한 줄당 한 경로, 최대 5개<textarea id="newName" rows="2" placeholder="src/helper.js"></textarea></label>
 <div id="scope"></div>
 <h3>2. 담당자와 검토</h3><label>개발 총괄<select id="codeLead"></select></label><div id="crewPick"></div>
 <details><summary>총괄에게 파일 추천받기 · 선택 사항</summary>
 <p>검색으로 경로를 좁히면 표시된 목록 중 앞 150개까지 총괄에게 보냅니다. 요청문과 파일명만 전달하며 추천은 별도 1회 호출입니다.</p>
 <button class="option" id="suggestCode">보낼 경로 확인</button><p id="suggestResult"></p></details>
 <details><summary>검토 방식과 호출 한도</summary><label><input type="checkbox" id="peerReview" checked>통합안 교차 검토 · 실무 후보가 있을 때</label>
 <label><input type="checkbox" id="strictModel">작성 모델과 다른 모델의 검토 필수</label>
 <label><input type="checkbox" id="extraRound"  checked>두 번째 보완까지 허용</label>
 <label>업무당 AI 호출 한도<select id="callLimit"><option value="6">6회</option><option value="12" selected>12회</option><option value="18">18회</option></select></label>
 <label><input type="checkbox" id="allowAlternate">응답 실패 시 선택한 다른 직원에게 한 번 재배정</label>
 </details><h3>3. 시작 전 확인</h3><label><input type="checkbox" id="swarmMode">직원별 Git 작업 트리 · 실무자별 로컬 브랜치를 만들고 선택한 검사 실행</label><label><input type="checkbox" id="doTest">신뢰하는 코드만 선택했으며 임시 폴더에서 Node 테스트 실행에 동의함</label>
 <p>JS·TS 문법과 JSON 형식을 확인합니다. Python 3과 JDK가 설치되면 Python 문법과 Java 컴파일도 검사합니다. 외부 의존성은 포함되지 않습니다. 테스트에는 선택한 파일만 쓰며 외부 패키지는 설치하지 않습니다. 테스트는 이 PC에서 실행되며 완전히 격리되지 않습니다.</p>
 <div class="projectFooter"><button class="primary full" id="launchCode">전송 범위 확인 후 시작</button></div></details><button class="option" id="getDiagnostics">프로젝트 진단 저장</button></section>`)
 const desk=$('desk'),out=desk.querySelector('output'),info=$('runInfo'),form=$('newWork'),lead=$('codeLead')
 if(typeof seed==='string'&&seed){
  form.open=true
  $('codeGoal').value=seed.slice(0,2500).toWellFormed()
  const note=put(form,'p',seed.length>2500?'승인안이 2,500자를 넘어 앞부분만 채웠습니다. 원문을 열어 필요한 부분으로 수정하세요.':'승인안을 불러왔어요. 파일과 전송 범위를 확인한 뒤 시작하세요.')
  $('codeGoal').parentElement.after(note)
  if(seed.length>2500){
   const more=put(form,'details','');put(more,'summary','승인안 전체 보기');put(more,'pre',seed);note.after(more)
  }
 }
 if(!officeId&&isDesktopPC){
  const own=put(desk,'button','셋톡 자체 유지보수','option')
  own.onclick=openMaintenance
 }
 let root='',previous='',staff=[],timer
 const picked=new Set()
 const report=e=>out.textContent=e.message
 const api=d=>localAction('project',d)
 $('getDiagnostics').onclick=async()=>{
  try{
   const data=await api({op:'diagnose'})
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
   link.download='SetTalk-diagnostics.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  }catch(e){report(e)}
 }
 const box=(el,name,value)=>{const l=put(el,'label',''),b=put(l,'input','');b.type='checkbox';b.value=value;l.append(document.createTextNode(name));return b}
 const checked=id=>Array.from($(id).querySelectorAll(':checked'),x=>x.value)
 const panel=(el,title,text)=>{const d=put(el,'details','');put(d,'summary',title);put(d,'pre',text)}
 function choose(){
  const c=$('crewPick');c.replaceChildren()
  for(const id of picked)if(id===lead.value||!staff.some(a=>a.id===id))picked.delete(id)
  put(c,'strong','실무 후보')
  if(!staff.length){put(c,'p','이 사무실에서 실행 가능한 로컬 Codex 또는 Antigravity 직원이 필요합니다.');return}
  const search=put(c,'input');search.type='search';search.placeholder='이름, 팀 또는 역할 검색';search.setAttribute('aria-label','실무 후보 검색')
  const summary=put(c,'small','');summary.setAttribute('aria-live','polite')
  const list=put(c,'div','','projectCandidates'),rows=[]
  for(const a of staff)if(a.id!==lead.value){
   const member=team.find(m=>m.id===a.id)
   const label=put(list,'label','','projectCandidate')
   const check=put(label,'input');check.type='checkbox';check.value=a.id;check.checked=picked.has(a.id)
   if(member){const avatar=put(label,'img');avatar.src=staffImage(member);avatar.alt=''}
   const text=put(label,'span','')
   put(text,'strong',a.name+(member?.role?' · '+member.role:''))
   put(text,'small',[levels[member?.level],a.model].filter(Boolean).join(' · '))
   check.onchange=()=>{if(check.checked)picked.add(a.id);else picked.delete(a.id);render()}
   rows.push({label,check})
  }
  function render(){
   const phrase=search.value.trim().toLowerCase()
   for(const {label,check} of rows){label.hidden=!label.textContent.toLowerCase().includes(phrase);check.disabled=picked.size>=3&&!check.checked}
   summary.textContent='선택 '+picked.size+'/3 · '+(staff.filter(a=>picked.has(a.id)).map(a=>a.name).join(', ')||'총괄 단독 작업')
  }
  search.oninput=render;render()
 }
 lead.onchange=choose
 function paint(j){
  info.replaceChildren();previous=j?.id||''
  form.hidden=['실행 중','승인 대기','복구 확인 필요'].includes(j?.status)
  if(!j){form.open=true;return}
  if(seed&&form.hidden)put(info,'p','기존 코드 작업을 먼저 마쳐 주세요. 승인안은 개발 기록에서 다시 열 수 있어요.')
  put(info,'strong',j.status+' · '+j.goal)
  put(info,'p',j.root)
  if(j.members){
   put(info,'p','AI 호출 '+j.calls+' / '+j.limit+'회 · '+(j.review?'교차 검토 켜짐':'교차 검토 없음')+' · 최대 '+(j.maxRounds-1)+'회 보완')
   const flow=put(info,'div','')
   flow.style.cssText='background:#ebf3ff;border-radius:14px;padding:12px;color:#1b385c'
   put(flow,'strong',j.events.at(-1)||'작업 준비')
   for(const [i,t] of (j.tasks||[]).entries()){
    const owner=t.author&&t.author!==t.name?t.name+' → '+t.author:t.name
    put(flow,'p',(i+1)+'. '+owner+' · '+t.state+(t.depends.length?' · 선행 업무 '+t.depends.map(n=>n+1).join(', '):'')+'\n'+t.task).style.whiteSpace='pre-wrap'
   }
   if(j.instructions?.length)panel(info,'대표 수정 의견',j.instructions.join('\n'))
   if(j.writerName)put(info,'p','통합 담당 · '+j.writerName)
   for(const r of j.reviews)put(info,'pre',r.by+(r.model?' · '+r.model:'')+' · '+(r.pass?'검토 통과':'보완 요청')+'\n'+r.reason)
   if(j.status==='실패'&&(j.calls>=j.limit||j.rounds.length>=j.maxRounds))put(info,'p','보완 또는 호출 한도에 도달했습니다. 원본은 그대로 유지되며 새 작업으로 시작할 수 있습니다.')
   if(j.rounds.length)panel(info,'검증 및 보완 내역',j.rounds.map((r,i)=>(i+1)+'차 · '+(r.manual?'직접 확인':r.pass?'완료':'보완')+'\n'+r.reason).join('\n'))
   panel(info,'전체 실행 기록',j.events.join('\n'))
  }else put(info,'pre',[...j.events,...(j.plan||[])].join('\n'))
  if(j.notes)panel(info,'직원별 검토 의견',j.notes.join('\n\n'))
  if(j.summary)put(info,'p',j.summary)
  if(j.swarm)for(const t of j.tasks||[])if(t.candidate)panel(info,t.author+' · 직원 변경 비교',t.candidate.branch+'\n'+t.candidate.report+'\n'+t.candidate.patch)
  if(j.report)put(info,'pre',j.report)
  let feedback
  if(j.after&&['승인 대기','반영 완료'].includes(j.status)){
   const check=put(info,'button','원본 충돌 확인','option'),note=put(info,'p')
   note.setAttribute('role','status')
   check.onclick=async()=>{
    check.disabled=true
    try{
     const {conflicts,count}=await api({op:'conflicts',id:j.id})
     note.textContent=conflicts.length?'외부 변경 또는 읽기 실패 · '+conflicts.join(', '):count+'개 파일 일치 · 실제 반영 시 다시 검사합니다.'
    }catch(e){note.textContent=e.message}finally{check.disabled=false}
   }
  }
  if(j.after)for(const name of Object.keys(j.after)){
   if(/\.html$/i.test(name)&&j.after[name])staticReview(info,j.before,j.after,name)
  }
  if(j.after)for(const n of j.edit){
   if(j.before[n]===j.after[n])continue
   const diff=reviewLines(j.before[n],j.after[n])
   const section=put(info,'details'),title=put(section,'summary',n+' · '+(j.before[n]===null?'신규 · ':'')+'+'+diff.added+' / −'+diff.removed)
   if(diff.coarse)put(section,'small','큰 변경은 첫 줄부터 마지막 변경 줄까지 묶어 표시합니다.')
   section.ontoggle=()=>{
    if(!section.open||section.querySelector('pre'))return
    const block=put(section,'pre')
    for(const line of diff.lines){
     const part=put(block,'span',line.text+'\n')
     part.style.background=line.sign==='+'?'#dcf9e9':line.sign==='-'?'#ffe2df':'transparent'
    }
    if(feedback){
     const number=put(section,'input')
     number.type='number';number.min=1;number.max=diff.size;number.value=diff.first
     number.setAttribute('aria-label','수정안 줄 번호')
     put(section,'button','이 줄을 수정 요청에 추가','option').onclick=()=>{
      if(!number.value||!number.reportValidity())return
      const tag=n+' '+number.value+'행 · '
      if(feedback.value.length+tag.length+1>feedback.maxLength)return report(Error('추가 의견의 길이를 줄여 주세요.'))
      feedback.value+=(feedback.value?'\n':'')+tag
      feedback.parentNode.open=true;feedback.focus()
     }
    }
   }
  }
  const manual=!!j.manual?.length||!!j.report?.includes('자동 검사 미지원')
  if(manual&&j.status==='승인 대기')put(info,'strong','검증 미완료 · 미검사 파일을 직접 확인한 뒤 반영하세요.').style.color='#b44218'
  function action(label,op,q){
   put(info,'button',label,op==='apply'?'primary full':'option').onclick=async()=>{
    if(!confirm(q))return
    try{clearTimeout(timer);await api({op,id:j.id,consent:true,manualConfirmed:['branch','apply'].includes(op)&&manual});await refresh()}catch(e){report(e)}
   }
  }
  if(['실패','중단됨'].includes(j.status)&&j.members&&j.calls<j.limit&&j.rounds.length<j.maxRounds)action('중단된 단계부터 재시도','retry','기존 요청과 선택 파일을 같은 직원에게 다시 전송할 수 있습니다. 남은 한도 내에서 계속할까요?')
  if(['승인 대기','반영 완료'].includes(j.status))put(info,'button','Git 패치 저장 · 원본 변경 없음','option').onclick=async()=>{
   try{
    const {patch}=await api({op:'patch',id:j.id})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([patch],{type:'text/plain'}))
    a.download='SetTalk-'+j.id+'.patch';document.body.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   }catch(e){report(e)}
  }
  if(j.status==='승인 대기'){
   if(j.recheckFailed)put(info,'strong','재검사 실패 · 반영 보류')
   action('수정안 다시 검사 · AI 호출 없음','recheck','변경 충돌을 확인하고 임시 폴더에서 기존 검사와 선택한 테스트를 다시 실행할까요?')
  }
  if(j.branchInfo)put(info,'pre','로컬 검토 브랜치 · '+j.branchInfo.count+'개 파일\n'+j.branchInfo.branch+'\n'+j.branchInfo.commit)
  else if(j.status==='승인 대기')action(j.swarm?'직원 변경 검토 후 통합 브랜치 생성':'별도 Git 브랜치에 저장','branch',(j.swarm?'직원별 변경과 최종 통합안을 검토했나요? 직원 커밋 이력도 포함됩니다. ':'')+(manual?'미검사 파일을 직접 확인했나요? ':'')+'현재 HEAD에서 로컬 검토 브랜치와 커밋을 만듭니다. 원본 폴더, 스테이징 영역, 원격 저장소는 유지합니다. 진행할까요?')
  if(j.status==='승인 대기')action(manual?'직접 검증 후 반영':'검토 완료 · 원본 반영','apply',manual?'자동 검사가 끝나지 않았습니다. 미검사 파일을 직접 검증했고 원본에 반영할까요?':'변경 내용을 검토했나요? 선택한 원본 파일에 적용합니다.')
  if(j.status==='승인 대기'&&j.members&&j.rounds.length<j.maxRounds&&j.calls+(j.review?2:1)<=j.limit){
   const edit=put(info,'details','')
   put(edit,'summary','반영 전 추가 수정 요청')
   const input=put(edit,'textarea','');input.maxLength=1200;input.placeholder='예) 기존 함수 이름을 유지해서 다시 검토해 줘.'
   put(edit,'button','총괄에게 보내기','option').onclick=async function(){
    if(!input.value.trim()||!confirm('기존 파일과 추가 의견을 같은 팀으로 보내 다시 검증할까요? 남은 보완 횟수와 호출 한도를 사용합니다.'))return
    this.disabled=true
    try{await api({op:'revise',id:j.id,comment:input.value,consent:true});await refresh()}catch(e){this.disabled=false;report(e)}
   }
  }
  if(j.status==='반영 완료')action('직전 변경 되돌리기','undo','새로 만든 파일은 제거하고 기존 파일을 복구합니다.')
  if(j.status==='복구 확인 필요')action('중단된 변경 복구','recover','변경 전 파일로 복원할까요?')
  if(form.hidden&&j.status!=='복구 확인 필요')action('작업 취소','cancel','진행 중인 AI 호출은 사용량이 발생할 수 있습니다. 결과를 폐기할까요?')
 }
 async function refresh(){
  const {job,staff:people}=await api({op:'status'})
  if(!modal.open||!desk.isConnected)return
  staff=people;lead.replaceChildren()
  for(const a of staff)lead.add(new Option(a.name+(team.find(m=>m.id===a.id)?.role?' · '+team.find(m=>m.id===a.id).role:'')+' — '+a.model,a.id))
  choose();paint(job)
  if(job?.status==='실행 중')timer=setTimeout(()=>{if(modal.open&&desk.isConnected)refresh().catch(report)},1800)
 }
 const recentKey='project-roots-'+officeId+'-'+state.officeCode
 let roots=[]
 try{roots=JSON.parse(localStorage.getItem(recentKey)||'[]').filter(x=>typeof x==='string').slice(0,5)}catch{roots=[]}
 for(const name of roots)$('recentRoot').add(new Option(name,name))
 $('recentRoot').onchange=()=>{$('rootPath').value=$('recentRoot').value}
 $('chooseRoot').onclick=async()=>{try{const v=await api({op:'folder'});if(v.root)$('rootPath').value=v.root}catch(e){report(e)}}
 $('scanRoot').onclick=async()=>{
  try{
   out.textContent='';const v=await api({op:'scan',root:$('rootPath').value.trim()})
   root=$('rootPath').value=v.root
   $('suggestResult').textContent=''
   const area=$('scope');area.replaceChildren()
   put(area,'p',(v.git?'Git 작업 폴더 · ':'')+'최대 24개, 파일당 48KB 이하, 합계 120KB 미만 · 선택한 파일만 전송')
   const filter=put(area,'input','');filter.placeholder='파일명 검색'
   const list=put(area,'div','','files')
   try{localStorage.setItem(recentKey,JSON.stringify([root,...roots.filter(x=>x!==root)].slice(0,5)))}catch{}
   const changes=new Set(v.changed||[])
   for(const f of [...changes,...v.files.filter(x=>!changes.has(x))])box(list,(changes.has(f)?'Git 변경 · ':'')+f,f)
   filter.oninput=()=>{for(const l of list.children)l.hidden=!l.textContent.toLowerCase().includes(filter.value.toLowerCase())}
  }catch(e){report(e)}
 }
 $('suggestCode').onclick=async function(){
  const goal=$('codeGoal').value.trim(),id=lead.value,folder=root
  if(!folder||folder!==$('rootPath').value||!goal||!id)return report(Error('폴더, 요청, 총괄을 먼저 선택하세요.'))
  const candidates=Array.from($('scope').querySelectorAll('input[type=checkbox]')).filter(b=>!b.parentElement.hidden).slice(0,150)
  const names=candidates.map(b=>b.value)
  if(!names.length)return report(Error('검색 결과가 없습니다.'))
  if(!confirm('총괄 AI에 요청문과 아래 '+names.length+'개 경로를 전송합니다. 파일 내용은 보내지 않습니다. 기존 선택이 추천 목록으로 바뀝니다.\n'+names.join('\n')))return
  this.disabled=true
  try{
   out.textContent='';$('suggestResult').textContent='총괄이 파일명을 검토하고 있어요.'
   const v=await api({op:'recommend',goal,id,root:folder,names,consent:true})
   if(!desk.isConnected||root!==folder||lead.value!==id||goal!==$('codeGoal').value.trim()||!candidates[0].isConnected)return
   for(const b of $('scope').querySelectorAll('input[type=checkbox]'))b.checked=v.names.includes(b.value)
   $('suggestResult').textContent=v.reason+' · '+v.names.join(', ')+' · 선택을 직접 바꿔도 돼요.'
  }catch(e){if(desk.isConnected){$('suggestResult').textContent='추천 실패';report(e)}}finally{this.disabled=false}
 }
 $('launchCode').onclick=async function(){
  if(!root||root!==$('rootPath').value)return report(Error('폴더를 다시 불러오세요.'))
  const names=checked('scope'),fresh=$('newName').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  names.push(...fresh)
  const ids=[lead.value,...checked('crewPick')]
  if(!lead.value||!names.length||!$('codeGoal').value.trim())return report(Error('수정 요청, 파일, 총괄을 확인하세요.'))
  const limit=Number($('callLimit').value),review=$('peerReview').checked&&ids.length>1,deep=$('extraRound').checked
  if(!confirm('선택 직원의 AI 서비스에 요청과 아래 파일 전체를 보냅니다. 비밀 정보가 없는지 확인하세요. 보완 최대 '+(deep?2:1)+'회 · AI 호출 최대 '+limit+'회. 새 작업은 직전 되돌리기 기록을 대체합니다.\n'+staff.filter(a=>ids.includes(a.id)).map(a=>a.name+' / '+a.model).join(', ')+'\n'+names.join('\n')))return
  this.disabled=true
  try{
   out.textContent=''
   await api({op:'start',swarm:$('swarmMode').checked,goal:$('codeGoal').value,root,names,fresh,ids,review,strict:$('strictModel').checked,limit,deep,consent:true,previous,test:$('doTest').checked,fallback:$('allowAlternate').checked})
   await refresh()
  }catch(e){report(e)}finally{this.disabled=false}
 }
 refresh().catch(report)
}

// Bound matrix memory for generated or heavily rearranged files.
function reviewLines(before,after){
 const a=before===null?[]:before.split('\n'),b=after.split('\n')
 let i=0,j=0,m=a.length,n=b.length,added=0,removed=0
 while(i<m&&i<n&&a[i]===b[i])i++
 j=i
 while(m>i&&n>j&&a[m-1]===b[n-1]){m--;n--}
 const first=Math.min(j+1,b.length),width=n-j+1,base=i,lines=[]
 const coarse=(m-i+1)*width>1500000
 const matrix=coarse?null:new Uint32Array((m-i+1)*width)
 const pos=(x,y)=>(x-base)*width+y-base
 if(matrix)for(let x=m-1;x>=i;x--)for(let y=n-1;y>=j;y--){
  matrix[pos(x,y)]=a[x]===b[y]?matrix[pos(x+1,y+1)]+1:Math.max(matrix[pos(x+1,y)],matrix[pos(x,y+1)])
 }
 while(i<m||j<n){
  if(!coarse&&i<m&&j<n&&a[i]===b[j]){i++;j++;continue}
  if(i<m&&(coarse||j===n||matrix[pos(i+1,j)]>=matrix[pos(i,j+1)])){
   removed++;lines.push({sign:'-',text:'− '+(i+1)+' │ '+a[i++]})
  }else{
   added++;lines.push({sign:'+',text:'+ '+(j+1)+' │ '+b[j++]})
  }
 }
 return {added,removed,lines,first,size:b.length,coarse}
}

// Inert HTML preview. Only selected local CSS is embedded. No scripts, forms or external resources.
function staticReview(parent,before,after,name){
 const section=put(parent,'details')
 put(section,'summary','화면 미리보기 · '+name)
 put(section,'small','선택한 HTML과 CSS만 표시합니다. 스크립트와 네트워크는 차단됩니다.')
 const state=put(section,'select'),size=put(section,'select')
 state.setAttribute('aria-label','미리보기 버전');size.setAttribute('aria-label','미리보기 너비')
 state.add(new Option('수정안','after'))
 if(before[name]!=null)state.add(new Option('원본','before'))
 for(const [label,width] of [['스마트폰','390'],['태블릿','834'],['PC','1280']])size.add(new Option(label+' · '+width+'px',width))
 const viewport=put(section,'div')
 viewport.style.cssText='overflow:auto;max-width:100%;padding:6px;background:#e7eef7;border-radius:12px'
 function render(){
  viewport.replaceChildren()
  if(!section.open)return
  const files=state.value==='after'?after:before
  const frame=document.createElement('iframe')
  frame.setAttribute('sandbox','')
  frame.referrerPolicy='no-referrer'
  frame.title='정적 화면 미리보기'
  frame.style.cssText='display:block;background:white;border:0;height:460px;max-width:none;width:'+Number(size.value)+'px'
  frame.tabIndex=-1
  const template=document.createElement('template')
  template.innerHTML=files[name]
  const body=template.content
  for(const node of body.querySelectorAll('script,meta,base,object,iframe,frame,embed,svg,math,template,noscript'))node.remove()
  for(const link of body.querySelectorAll('link')){
   const url=new URL('https://preview.invalid/'+name)
   let key
   try{
    const target=new URL(link.getAttribute('href')||'',url)
    if(target.origin===url.origin)key=decodeURIComponent(target.pathname.slice(1))
   }catch{}
   if(link.rel==='stylesheet'&&key?.endsWith('.css')&&Object.hasOwn(files,key)&&files[key]){
    const css=document.createElement('style')
    css.textContent=files[key].replaceAll('<','\\3c ')
    link.replaceWith(css)
   }else link.remove()
  }
  for(const tag of body.querySelectorAll('*')){
   for(const attr of [...tag.attributes])if(/^(on|href|src|action|target|poster|data$|ping|formaction|autofocus)/i.test(attr.name))tag.removeAttribute(attr.name)
  }
  frame.srcdoc='<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+template.innerHTML
  viewport.append(frame)
 }
 section.ontoggle=state.onchange=size.onchange=render
}
