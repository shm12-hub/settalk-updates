import {enqueue} from './huddle.js'
const staff=(s,id)=>s.team.find(a=>a.kind==='guest'&&a.worker&&a.id===id)
const live=m=>['대기','작성 중','질문 중'].includes(m?.status)
const requireValue=(v,msg='업무가 바뀌었어요. 다시 확인하세요.')=>{if(!v)throw Error(msg)}
const find=(s,t)=>s.huddle?.find(m=>m.id===t.request)
const current=p=>p.steps[p.index]
function cancel(s,t){
 for(const m of s.huddle||[])if((m.id===t.request||m.parent===t.request)&&live(m))m.status='취소'
}
function send(s,p,t){
 const a=staff(s,t.owner)
 t.name=a?.name||'담당자 없음'
 t.request=''
 if(!a)return
 const role=t.type==='work'?'총괄이 맡긴 일만 수행하고 구체적인 코드 또는 검토 근거를 답하세요.\n'+t.order:
  t.type==='plan'?'개발 총괄입니다. 아래 명단에서 적합한 직원 1~3명을 골라 서로 독립적인 일을 배분하세요. 코드 작성자를 포함하세요.':
  t.type==='review'?'개발 총괄입니다. 모든 결과를 검토하세요. 수정이 꼭 필요하면 한 번만 재배정하세요. 충분하면 최종 코드와 검토 결과, 미확인 사항을 일반 문장으로 답하세요.':
  '최종 검토입니다. 수정 결과를 취합해 최종 코드와 적용 방법, 남은 문제와 테스트할 항목을 보고하세요. 재배정할 수 없습니다.'
 let body=role+(t.type==='final'&&t.order?'\n수정 지시 · '+t.order:'')
 if(['plan','review'].includes(t.type)){
  const others=s.team.filter(b=>b.kind==='guest'&&b.worker&&b.id!==a.id&&b.id!==p.auditor)
  const roster=others.length?others:[a]
  t.roster=roster.map(b=>b.id)
  const cmd=t.type==='plan'?'/배정':'/수정'
  body+='\n직원 번호와 역할\n'+roster.map((b,i)=>(i+1)+' '+b.name+' · '+b.role+(Date.now()-b.last<60000?' · 접속':' · 연결 대기')).join('\n')
  body+='\n'+(t.type==='plan'?'반드시':'재배정할 때만')+' 아래 형식으로 각 직원당 한 줄씩 최대 세 줄만 출력하세요. 같은 번호 중복, 부가 설명, 코드 블록 금지.\n'+cmd+' 1 구체적인 업무 내용'
 }
 const from=t.type==='work'&&t.owner!==p.lead?p.lead:'me'
 const m=enqueue(s,from,t.owner,body+'\n파일 변경, 외부 실행, 배포 금지. 실행하지 않은 테스트는 명시하세요.',{devTask:p.id,devStep:p.steps.indexOf(t),leadControl:t.type!=='work'})
 t.request=m.id
}
function next(s,p,type){
 const label={plan:'업무 분배',review:'결과 검토',final:'최종 종합'}[type]
 const t={type,label,owner:p.lead}
 p.index=p.steps.length;p.steps.push(t);send(s,p,t)
 p.status=t.request?'진행 중':'확인 필요'
 if(!t.request)p.issue='새 총괄을 선택하세요.'
}
export function startLead(s,p,id){
 requireValue(staff(s,id),'개발 총괄을 선택하세요.')
 s.devLead=p.lead=id
 next(s,p,'plan')
}
function orders(s,t,text){
 const lines=text.trim().split(/\r?\n/).filter(x=>x.trim())
 if(lines.length>3)return
 const used=new Set(),rows=[]
 for(const line of lines){
  const r=line.trim().match(/^\/(배정|수정)\s+([1-9]\d?)\s+(.{1,900})$/u)
  if(!r||r[1]!== (t.type==='plan'?'배정':'수정'))return
  const owner=t.roster[Number(r[2])-1]
  if(!staff(s,owner)||used.has(owner))return
  used.add(owner);rows.push({owner,order:r[3],type:'work',label:t.type==='plan'?'실무':'보완',round:t.type})
 }
 return rows.length?rows:null
}
export function advanceLead(s,p){
 let changed=false
 for(let i=0;i<p.steps.length;i++){
  const t=p.steps[i],m=find(s,t)
  if(t.answer)continue
  if(live(m)&&staff(s,t.owner))continue
  if(!m?.reply||m.status!=='답변 완료'||/^\/보류/.test(m.reply)){
   p.index=i;p.status='확인 필요';p.issue=m?.issue||m?.reply||'담당자 연결을 확인하세요.'
   return true
  }
  if(t.type==='plan'||t.type==='review'&&/^\/(수정|배정)/.test(m.reply)){
   const tasks=orders(s,t,m.reply)
   if(!tasks){p.status='확인 필요';p.issue='배정 형식이나 직원 번호를 확인할 수 없어요. 총괄에게 다시 요청하세요.';return true}
   t.answer=m.reply;p.index=p.steps.length
   p.steps.push(...tasks)
   for(const x of tasks)send(s,p,x)
   return true
  }
  if(t.type!=='work'&&/^\/(수정|배정)/.test(m.reply)){
   p.status='확인 필요';p.issue='추가 배정 한도에 도달했어요. 최종 종합을 다시 요청하세요.';return true
  }
  t.answer=m.reply;changed=true
  if(t.type!=='work'){p.status='검토 대기';return true}
 }
 const pending=p.steps.findIndex(t=>!t.answer)
 if(pending<0){next(s,p,current(p).round==='plan'?'review':'final');return true}
 if(p.index!==pending){p.index=pending;changed=true}
 return changed
}
export function changeLead(s,p,d){
 requireValue(['진행 중','확인 필요'].includes(p.status)&&d.lead===p.lead&&staff(s,d.owner))
 const t=current(p)
 if(d.op==='lead'){
  requireValue(d.owner!==p.lead,'현재 총괄과 다른 직원을 선택하세요.')
  s.devLead=p.lead=d.owner
  if(t.type==='work')return
 }else{
  requireValue(d.op==='retry')
  if(t.type!=='work')requireValue(d.owner===p.lead)
 }
 cancel(s,t);t.owner=d.owner
 send(s,p,t);delete p.issue;p.status='진행 중'
}
