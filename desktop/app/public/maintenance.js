if(isDesktopPC){
 let last=0
 for(const [event,code] of [['error','ui'],['unhandledrejection','asyncUI']]){
  window.addEventListener(event,()=>{
   if(Date.now()-last<2000)return
   last=Date.now();localAction('ui-event',{code}).catch(()=>{})
  })
 }
}
async function openMaintenance(){
 show('셋톡 유지보수',`<section id="maint">
 <style>
 #modal:has(#maint){width:min(700px,95vw);max-width:95vw}
 #maint{display:grid;gap:14px;line-height:1.55;overflow-wrap:anywhere}
 #maint article{background:#fff;padding:16px;border:1px solid #dfe8f4;border-radius:18px;display:grid;gap:10px;min-width:0}
 #maint h3,#maint p{margin:0}#maint small{color:#51667e}
 #maint .mtStatus{background:linear-gradient(115deg,#eaf3ff,#effaf7);color:#124e99}
 #maint .mtRow{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,195px),1fr));gap:10px}
 #maint label{display:block;min-width:0}#maint :is(select,input:not([type=checkbox]),textarea){width:100%;display:block;margin-top:6px;box-sizing:border-box}
 #maint input[type=checkbox]{width:auto;vertical-align:middle;margin-right:8px}
 #maint .mtFiles,#maint pre{max-height:220px;overflow:auto;background:#f2f6fc;border-radius:12px;padding:10px}
 #maint pre{font:13px/1.6 monospace;white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px}
 #maint summary{cursor:pointer;font-weight:650}#maint button{margin:0;height:auto;min-height:42px;white-space:normal}
 #maint .mtFiles label{padding:5px}#maint .mtFiles [hidden],#maint [hidden]{display:none!important}
 #maint output{color:#ab3d16}
 </style>
 <article class="mtStatus"><strong>개발 사무실 · GitHub</strong><small>원본 확인 중…</small><button id="mtCheck" class="option">실행 환경 점검</button><div id="mtReadiness" role="status"></div></article>
 <div id="mtJob" aria-live="polite"></div>
 <article><h3>오류 진단</h3><div id="mtIssues"></div><small>최근 24시간 중 현재 버전에서 발생한 오류만 배정합니다. 이전 버전과 기록 시점이 불명확한 오류는 비교용입니다. 오류는 원인 확인이 필요한 단서입니다.</small></article>
 <article><h3>담당자</h3><div class="mtRow"><label>제작<select id="mtWriter"></select></label><label>독립 검토<select id="mtReviewer"></select></label></div>
 <small>기존 직원 중 이 PC에 연결된 Codex 또는 Antigravity 직원 2명이 필요합니다. 원본은 Git으로 받아 별도 폴더에서 작업합니다.</small>
 <button id="mtRefresh">직원 · 진단 새로고침</button>
 <label><input id="mtReserve" type="checkbox">시작할 때 GitHub 개발 브랜치 자동 생성</label>
 <small>공개 브랜치에는 원본만 올립니다. 수정본은 승인 후 전송하며, 작업을 취소해도 만든 원격 브랜치는 남습니다.</small>
 <label><input id="mtSuite"  type="checkbox">Docker 격리 기능 테스트 11종 추가</label>
 <small>기본 검사는 소스 문법, 모듈 경로, 화면 구조와 변경 범위입니다. 기능 테스트에는 Docker와 로컬 node:24-bookworm-slim 이미지가 필요합니다.</small>
 <details><summary>반복 오류 자동 배정</summary><p>같은 오류가 24시간 안에 3회 이상 감지되면 관련 소스와 오류 유형을 위 직원에게 전달합니다. 전체 하루 최대 1건, 한 건당 AI 호출 최대 6회입니다. GitHub 전송은 승인 전까지 대기합니다.</p></details>
 <button id="mtAuto"></button></article>
 <article><h3>직접 유지보수 요청</h3>
 <textarea id="mtGoal" rows="3" maxlength="1600" placeholder="문제 상황, 재현 방법과 기대하는 결과"></textarea>
 <details id="mtPaths"><summary>대상 파일 선택 · 1~6개</summary>
 <input id="mtSearch" type="search" placeholder="파일명 검색"><div class="mtFiles"></div>
 <label>새 파일 경로 (선택)<input id="mtNew" placeholder="예) public/notice.js"></label></details>
 <small id="mtPicked"></small><button id="mtStart" class="primary full">작업 범위 확인 후 시작</button>
 <small>GitHub main의 desktop/app 기준입니다. 개인 기록과 배포 설정은 대상에서 제외됩니다.</small></article>
 <details><summary>이전 작업</summary><div id="mtPast"></div></details>
 </section>`)
 const box=$('maint'),files=box.querySelector('.mtFiles'),panel=$('mtJob'),auto=$('mtAuto')
 const selected=()=>[...files.querySelectorAll(':checked')].map(x=>x.value)
 const count=()=>$('mtPicked').textContent=selected().join(' · ')||'선택한 파일 없음'
 let sending=false,signature='',timer,seq=0,settings
 const send=async data=>{
  if(sending)return
  sending=true;$('error').textContent=''
  try{await load(data)}catch(e){if(box.isConnected){err(e);load().catch(()=>{})}}finally{sending=false}
 }
 function jobView(j,busy){
  const key=JSON.stringify([j?.id,j?.status,j?.calls,j?.reviews?.length,j?.note,j?.recheck,busy])
  if(key===signature)return
  signature=key;panel.replaceChildren()
  if(!j)return
  const card=put(panel,'article','')
  put(card,'strong',j.status+' · '+(j.automatic?'자동 배정':'직접 요청'))
  put(card,'p',j.goal)
  put(card,'small',j.writer.name+' → '+j.reviewer.name+' · AI '+j.calls+'회 · '+(j.round||0)+'/3차')
  put(card,'small',j.branch+(j.reserved?' · GitHub 생성됨':' · 로컬'))
  if(j.recheck)put(card,'small','재검사 '+(j.recheck.ok?'통과':'실패')+' · '+new Date(j.recheck.at).toLocaleString('ko-KR')+' · '+j.recheck.report.join(' / '))
  if(!busy&&j.status==='승인 대기'){
   const retry=put(card,'button','검토 커밋 재검사 · AI 호출 없음','option')
   retry.onclick=async()=>{
    retry.disabled=true
    try{await localAction('maintenance',{op:'recheck',id:j.id,commit:j.commit})}
    catch(e){err(e)}finally{retry.disabled=false;load().catch(err)}
   }
  }
  if(j.note)put(card,'output',j.note)
  for(const c of j.checks||[])put(card,'small','✓ '+c)
  for(const r of j.reviews)put(card,'p',r.round+'차 '+(r.pass?'통과':'보완')+' · '+r.reason)
  const act=(op,label,confirmText,cls='')=>{
   put(card,'button',label,cls).onclick=async ()=>{
    if(await inlineCheck(confirmText))send({op,id:j.id,commit:j.commit,confirm:true})
   }
  }
  if(busy&&!['복구 중','전송 중'].includes(j.status))act('cancel','작업 중지','진행 중인 호출은 끝날 수 있습니다. 추가 작업을 중지할까요?')
  if(j.diff){
   const details=put(card,'details','')
   put(details,'summary','코드 변경 내역');put(details,'pre',j.diff)
   details.open=j.status==='승인 대기'
  }
  if(!busy&&j.status==='복구 확인 필요')act('rollback','복구 다시 확인','개발 브랜치 복구를 계속할까요?')
  if(!busy&&['승인 대기','전송 확인 필요'].includes(j.status)){
   put(card,'small','GitHub 로그인과 저장소 쓰기 권한이 필요합니다. 공개 개발 브랜치만 생성하고 운영 버전은 그대로 유지합니다.')
   act('publish',j.status==='승인 대기'?'승인하고 GitHub 브랜치에 전송':'원격 상태 확인 · 재전송','변경 내용을 확인했나요? 공개 저장소의 '+j.branch+' 브랜치에 전송합니다.','primary')
   if(j.status==='승인 대기')act('rollback','반려하고 원본으로 복구','로컬 개발 브랜치를 작업 전으로 되돌릴까요?')
   else act('dismiss','전송 보류','원격 브랜치는 변경하지 않고 새 작업을 허용할까요?')
  }
  if(!busy&&j.commit&&['승인 대기','전송 완료','전송 확인 필요'].includes(j.status)){
   const audit=put(card,'button','원격 브랜치와 설치 파일 비교','option'),note=put(card,'small')
   audit.onclick=async()=>{
    audit.disabled=true;note.textContent='GitHub와 로컬 파일을 확인하고 있어요.'
    try{
     const r=await localAction('maintenance',{op:'audit',id:j.id,commit:j.commit})
     note.textContent=[r.unchanged?'main 기준 동일':'main 변경 또는 미확인',r.published?'원격 커밋 일치':'원격 커밋 불일치 또는 미전송','설치 파일 일치 '+r.installed.length+'/'+r.changed].join(' · ')
    }catch(e){note.textContent=e.message}finally{audit.disabled=false}
   }
  }
  if(j.status==='전송 완료'){
   const a=put(card,'a','GitHub 변경 내역 열기')
   a.href='https://github.com/'+settings.repo+'/compare/main...'+j.branch;a.target='_blank';a.rel='noopener'
  }
 }
 async function load(data={op:'view'},refresh=false){
  const id=++seq
  const v=await localAction('maintenance',data)
  if(!box.isConnected||!modal.open||id!==seq)return
  clearTimeout(timer)
  const initial=!settings
  settings=v
  box.querySelector('.mtStatus small').textContent=v.broken?'기록 확인 필요':v.repo+' · '+(v.auto?'자동 배정 켜짐':'수동 실행')+(v.waiting?' · '+v.waiting:'')
  if(initial){
   for(const path of v.files){
    const label=put(files,'label',''),check=put(label,'input','')
    check.type='checkbox';check.value=path;label.append(path);check.onchange=count
   }
   count()
  }
  if(initial||refresh){
   for(const [i,key] of ['writer','reviewer'].entries()){
    const picker=i?$('mtReviewer'):$('mtWriter'),last=picker.value||v.auto?.[key]
    picker.replaceChildren(new Option('직원 선택',''))
    for(const a of v.staff)picker.add(new Option(a.name+' · '+a.model,a.id))
    picker.value=v.staff.some(a=>a.id===last)?last:v.staff[i]?.id||''
   }
   if(initial){$('mtSuite').checked=!!v.auto?.suite;$('mtReserve').checked=!!v.auto?.reserve}
  }
  const issues=$('mtIssues');issues.replaceChildren()
  if(!v.issues.length)put(issues,'small','현재 확인할 오류가 없어요.')
  for(const issue of v.issues){
   put(issues,'button',issue.name+' · '+issue.count+'회'+(issue.previous?' · 이전 기록 '+issue.previous+'회':'')+'  ›','option').onclick=async ()=>{
    if($('mtGoal').value&&!await inlineCheck('입력한 요청과 선택 파일을 교체할까요?'))return
    $('mtGoal').value=issue.summary
    for(const c of files.querySelectorAll('input'))c.checked=issue.files.includes(c.value)
    $('mtNew').value='';count();$('mtGoal').focus()
   }
  }
  if(v.auto)box.querySelector('.mtStatus small').textContent+=' · '+(v.auto.reserve?'원격 브랜치 생성':'로컬 브랜치')+(v.auto.suite?' · Docker 검사':' · 기본 검사')
  auto.textContent=v.auto?'자동 배정 끄기':'반복 오류 자동 배정 켜기'
  $('mtStart').disabled=v.busy||v.broken||['승인 대기','전송 확인 필요','복구 확인 필요'].includes(v.job?.status)
  jobView(v.job,v.busy)
  const past=$('mtPast');past.replaceChildren()
  for(const old of v.history)put(past,'p',old.status+' · '+old.goal+' · '+old.branch)
  if(!v.history.length)put(past,'small','이전 작업이 없습니다.')
  timer=setTimeout(()=>{if(box.isConnected&&modal.open&&!sending)load().catch(err)},v.busy?2000:30000)
 }
 const members=()=>({writer:$('mtWriter').value,reviewer:$('mtReviewer').value,suite:$('mtSuite').checked,reserve:$('mtReserve').checked,consent:true})
 $('mtSearch').oninput=e=>{for(const label of files.children)label.hidden=!label.textContent.toLowerCase().includes(e.target.value.toLowerCase())}
 const checkButton=$('mtCheck'),result=$('mtReadiness')
 let generation=0
 box.addEventListener('change',()=>{generation++;result.replaceChildren()})
 checkButton.onclick=async()=>{
  const id=++generation
  checkButton.disabled=true;result.textContent='로컬 환경 확인 중…'
  try{
   const {checks}=await localAction('maintenance',{op:'readiness',...members()})
   if(id!==generation)return
   result.replaceChildren()
   for(const v of checks)put(result,'p',v.label+' · '+(v.ok?'준비됨':v.help))
   put(result,'small','GitHub 접속 권한은 실제 작업 시 확인합니다.')
  }catch(e){result.textContent=e.message}finally{checkButton.disabled=false}
 }
 $('mtRefresh').onclick=()=>load({op:'view'},true).catch(err)
 auto.onclick=async ()=>{
  if(settings&&(settings.auto||await inlineCheck(($('mtReserve').checked?'매 작업마다 공개 GitHub 브랜치를 생성합니다. ':'')+'반복 오류의 관련 소스를 선택한 AI 직원에게 자동으로 전송하고 수정·검토할까요? 구독 사용량이 발생합니다.')))send({op:'auto',enabled:!settings.auto,...members()})
 }
 $('mtStart').onclick=async ()=>{
  const names=selected(),fresh=$('mtNew').value.trim(),goal=$('mtGoal').value.trim()
  if(!goal||!names.length||names.length>6)return err(Error('목표와 파일 1~6개를 선택하세요.'))
  if(await inlineCheck(($('mtReserve').checked?'공개 GitHub 브랜치를 생성합니다. ':'')+'선택한 소스와 목표를 AI 직원에게 전송합니다. 최대 6회 호출하며 운영본은 유지됩니다.\n'+[...names,fresh].filter(Boolean).join('\n')))send({op:'start',goal,files:names,fresh,...members()})
 }
 await load().catch(err)
}
