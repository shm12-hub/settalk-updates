import {startLead,advanceLead,changeLead} from './lead.js'
import {enqueue} from './huddle.js'
const phases=[
 ['요구사항','목표와 제한을 정리하고 변경 범위와 완료 조건을 적으세요.'],
 ['코드 초안','요구사항을 반영한 구체적인 코드 또는 파일별 수정안을 작성하세요.'],
 ['동료 검토','초안을 독립적으로 검토하세요. 결함과 예외 상황, 재현 방법과 테스트 예시를 제시하세요.'],
 ['최종 수정안','검토 의견을 반영한 코드와 적용 순서, 직접 실행할 테스트와 남은 제약을 정리하세요.']
]
const active=m=>m&&['대기','작성 중','질문 중'].includes(m.status)
const check=(ok,msg='개발 업무가 변경됐어요. 다시 확인하세요.')=>{if(!ok)throw Error(msg)}
const person=(s,id)=>s.team.find(a=>a.kind==='guest'&&a.worker&&a.id===id)
function schedule(s,p){
 const t=p.steps[p.index],a=person(s,t.owner)
 check(a,'담당 직원을 다시 선택하세요.')
 if(t.type==='final'){
  t.name=a.name;t.request=enqueue(s,'me',a.id,t.label+' · '+t.order+'\n최종안을 다시 제출하세요. 파일 변경, 실행, 배포 금지.',{devTask:p.id,devStep:p.index,context:p.steps[p.index-1].answer.slice(-4500)}).id
  p.status='진행 중';delete p.issue;return
 }
 const text=['개발실 · '+t.label,phases[p.index][1],'실제 파일 변경, 실행, 배포는 하지 마세요. 제안과 확인한 사실을 구분하세요.',p.goal.slice(0,200)].filter(Boolean).join('\n\n')
 const prior=p.steps[p.index-1]
 const m=enqueue(s,prior&&person(s,prior.owner)&&prior.owner!==a.id?prior.owner:'me',a.id,text,{devTask:p.id,devStep:p.index})
 t.name=a.name;t.request=m.id;p.status='진행 중';delete p.issue
}
// Collect completed siblings even while a different branch is on hold.
// Only the current ticket may finish a step after cancellation or reassignment.
function collectReplies(s,p){
 let changed=false
 for(const [index,t] of p.steps.entries()){
  if(t.type!=='work'||t.answer||!t.request)continue
  const m=s.huddle?.find(x=>x.id===t.request&&x.devTask===p.id&&x.devStep===index&&x.to===t.owner)
  if(m?.status==='답변 완료'&&m.reply&&!/^\/보류/.test(m.reply)){
   t.answer=m.reply;changed=true
  }
 }
 return changed
}
function reviewFinal(s,p){
 if(!p.auditor){p.status='검토 대기';return}
 const source=p.index
 p.index=p.steps.length
 p.steps.push({label:'독립 검증',type:'audit',source,owner:p.auditor})
 requestAudit(s,p)
}
function requestAudit(s,p){
 const t=p.steps[p.index],a=person(s,p.auditor)
 if(!a||p.steps.some(x=>x.type!=='audit'&&x.owner===a.id)){
  p.status='확인 필요';p.issue='제작에 참여하지 않은 검증 담당자를 선택하세요.';return
 }
 t.name=a.name;t.owner=a.id
 t.request=enqueue(s,'me',a.id,'최종안 독립 검증',{devTask:p.id,devStep:p.index,leadControl:true,audit:true}).id
 p.status='진행 중';delete p.issue
}
function revision(s,p,prior,order,label){
 const step={label,owner:prior.owner,name:prior.name,order,type:'final'}
 p.index=p.steps.length;p.steps.push(step)
 if(!person(s,step.owner)){p.status='확인 필요';p.issue='수정 담당자를 선택하세요.';return}
 schedule(s,p)
}
function auditReply(s,p,t,m){
 const verdict=m.reply.match(/^(통과|반려)[ \t]*\r?\n\s*(\S[\s\S]*)$/)
 if(!verdict||/^(통과|반려)\s*$/m.test(verdict[2])){
  p.status='확인 필요';p.issue='판정 형식 오류 · 첫 줄 판정과 다음 줄 근거가 필요해요.';return
 }
 t.answer=m.reply
 if(verdict[1]==='통과'){p.status='검토 대기';return}
 if(p.repairs>=2){
  p.status='확인 필요';p.issue='자동 보완 2회 후 반려됐어요. 결과와 근거를 확인하고 직접 수정을 지시하세요.';return
 }
 p.repairs=(p.repairs||0)+1
 revision(s,p,p.steps[t.source],verdict[2],'검증 반영 '+p.repairs+'차')
}
export function advanceDev(s){
 const p=s.development
 let changed=false
 for(const prior of s.devHistory||[])if(prior.lead&&prior.status==='취소'&&collectReplies(s,prior))changed=true
 if(p?.lead&&collectReplies(s,p))changed=true
 if(s.off||p?.status!=='진행 중')return changed
 if(p.lead&&p.steps[p.index].type!=='audit'){
  const moved=advanceLead(s,p)
  if(p.status==='검토 대기')reviewFinal(s,p)
  return moved||changed
 }
 const t=p.steps[p.index],m=s.huddle?.find(x=>x.id===t.request)
 if(active(m)&&person(s,t.owner))return false
 if(!m?.reply||m.status!=='답변 완료'||/^\/보류/.test(m.reply)){
  p.status='확인 필요';p.issue=m?.issue||m?.reply||'답변을 받지 못했어요. 담당자를 확인해 주세요.'
  return true
 }
 if(t.type==='audit'){auditReply(s,p,t,m);return true}
 t.answer=m.reply
 if(p.index>=3){reviewFinal(s,p);return true}
 p.index++
 if(person(s,p.steps[p.index].owner))schedule(s,p)
 else{p.status='확인 필요';p.issue='다음 담당자를 선택하세요.'}
 return true
}
function stop(s,p){
 const roots=new Set((s.huddle||[]).filter(m=>m.devTask===p.id).map(m=>m.id))
 for(const m of s.huddle||[])if(active(m)&&(roots.has(m.id)||roots.has(m.parent)))m.status='취소'
}
export function devAction(s,d){
 check(!s.off,'먼저 출근하세요.')
 let p=s.development
 if(d.op==='start'){
  check(!p,'진행 중인 개발 업무가 있어요.')
  check(typeof d.goal==='string'&&d.goal.trim()&&d.goal.length<=4000,'개발 요청을 4,000자 이내로 입력하세요.')
  const auditor=d.auditor||'',criteria=d.criteria||''
  check(typeof criteria==='string'&&criteria.length<=600,'완료 기준은 600자 이내로 입력하세요.')
  check(!auditor||person(s,auditor)&&!(d.lead?[d.lead]:[d.writer,d.reviewer]).includes(auditor),'제작자와 다른 검증 담당자를 선택하세요.')
  if(d.lead){
   p=s.development={id:crypto.randomUUID(),goal:d.goal.trim(),criteria:criteria.trim(),auditor,started:Date.now(),index:0,steps:[]}
   startLead(s,p,d.lead);return
  }
  delete s.devLead
  check(person(s,d.writer)&&person(s,d.reviewer),'개발 담당자를 선택하세요.')
  const owners=[d.reviewer,d.writer,d.reviewer,d.writer]
  p=s.development={id:crypto.randomUUID(),goal:d.goal.trim(),criteria:criteria.trim(),auditor,started:Date.now(),index:0,steps:phases.map(([label],i)=>({label,owner:owners[i]}))}
  schedule(s,p);return
 }
 check(p&&p.id===d.id&&(!p.lead||d.lead===p.lead)&&p.steps[p.index].request===d.request&&p.index===d.index)
 const step=p.steps[p.index],audit=step.type==='audit'
 if(d.op==='revise'){
  const prior=audit?p.steps[step.source]:step
  check((p.status==='검토 대기'||audit&&step.answer?.startsWith('반려'))&&prior.answer&&typeof d.text==='string'&&d.text.trim()&&d.text.length<=1000)
  revision(s,p,prior,d.text.trim(),'대표 수정 요청');return
 }
 if(d.op==='cancel'||d.op==='finish'){
  check(d.op==='cancel'||p.status==='검토 대기'&&(!p.auditor||audit&&step.answer?.startsWith('통과')))
  if(p.lead)collectReplies(s,p)
  stop(s,p)
  p.status=d.op==='finish'?'완료':'취소';p.ended=Date.now()
  s.devHistory=[p,...(s.devHistory||[])].slice(0,8)
  delete s.development;return
 }
 if(audit){
  check(d.op==='retry'&&p.status==='확인 필요'&&!step.answer&&person(s,d.owner)&&!p.steps.some(x=>x.type!=='audit'&&x.owner===d.owner),'제작에 참여하지 않은 검증 담당자를 선택하세요.')
  stop(s,p);p.auditor=d.owner;requestAudit(s,p);return
 }
 check(!p.auditor||p.auditor!==d.owner,'검증 담당자에게 제작을 맡길 수 없어요.')
 if(p.lead)return changeLead(s,p,d)
 check(d.op==='retry'&&['진행 중','확인 필요'].includes(p.status)&&person(s,d.owner))
 stop(s,p)
 p.steps[p.index].owner=d.owner;schedule(s,p)
}
