import {guard} from '../sensitive.mjs'
import {department} from './channels.js'
const check=(ok,msg='업무가 바뀌었습니다. 다시 확인하세요.')=>{if(!ok)throw Error(msg)}
function clean(v,n){check(typeof v==='string'&&v.trim()&&v.length<=n,'내용과 길이를 확인하세요.');return v.trim()}
export function floorOf(a){
 if(a.level)return department(a.level)
 if(a.provider==='dot'||/^dot$/i.test(a.name))return 4
 if(['codex','cloud'].includes(a.provider)||/개발|코드|엔지니어|codex|antigravity/i.test(a.name+a.role))return 2
 if(/검토|품질|자료|문서|qa|검수/i.test(a.role))return 4
 return 1
}
export const available=a=>a.worker&&a.kind==='guest'&&Date.now()-a.last<=60000
export function boardState(s,a){
 const cards=s.cards||[],notes=s.notes||[]
 if(!a)return {cards,notes}
 const mine=cards.filter(x=>!x.run&&x.assignee===a.id&&x.stage!=='done')
 return {cards:mine,notes:notes.filter(n=>mine.some(c=>c.project===n.project))}
}
export const validRoom=(s,n)=>[1,2,4,6,8].includes(n)||Number.isInteger(n)&&n>=10&&!!s.areaNames?.[n]
export function validAreaNames(names){
 return names&&typeof names==='object'&&!Array.isArray(names)&&Object.entries(names).every(([id,name])=>
  (['1','2','4','6','8'].includes(id)||/^[1-9]\d$/.test(id))&&typeof name==='string'&&name.length>0&&name.length<=16&&name===name.trim()&&!/[\p{Cc}\p{Cf}<>]/u.test(name))
}
// Only the desktop server can attach an observed action. JSON requests cannot supply this symbol.
export const browserRecord=Symbol('browser record')
export function boardAction(s,a,d){
 if(d.action==='scope-guide'){
  check(!a&&d.version===(s.areaVersion||0),'지침이나 팀 구성이 변경됐어요. 다시 열어 주세요.')
  check(typeof d.guide==='string'&&d.guide.length<=1500,'지침은 1500자까지 입력할 수 있어요.')
  const guide=guard(d.guide.trim())
  if(d.scope==='office')s.officeGuide=guide
  else{
   check(d.scope==='room'&&validRoom(s,d.level),'해당 팀을 찾을 수 없어요.')
   s.roomGuides={...s.roomGuides,[d.level]:guide}
  }
  s.areaVersion=d.version+1
  return
 }
 if(d.action==='area-names'){
  check(!a,'대표만 구역 이름을 변경할 수 있어요.')
  check(d.version===(s.areaVersion||0),'다른 창에서 구역 이름을 저장했어요. 다시 열어 주세요.')
  check(validAreaNames(d.names),'구역 이름은 1~16자로 입력하세요. 꺾쇠와 제어 문자는 사용할 수 없어요.')
  check(Object.keys(s.areaNames||{}).every(k=>+k<10||d.names[k]),'기존 팀은 유지해야 해요.')
  s.areaNames={...d.names}
  s.areaVersion=d.version+1
  return
 }
 const cards=s.cards??=[],notes=s.notes??=[]
 const get=id=>s.team.find(t=>t.id===id&&t.worker)
 const live=id=>s.team.find(t=>t.id===id&&available(t))
 const now=Date.now(),action=d.action
 if(!a&&action==='staff'){
  check(Array.isArray(d.people)&&d.people.length===s.team.length&&new Set(d.people.map(p=>p.id)).size===s.team.length,'조직원이 변경됐습니다. 다시 열어 주세요.')
  check(!d.leader||get(d.leader),'기본 팀장을 다시 선택하세요.')
  for(const p of d.people){
   const member=s.team.find(t=>t.id===p.id)
   check(member&&validRoom(s,department(p.level)),'부서를 확인하세요.')
   member.level=department(p.level);member.role=clean(p.role,40)
  }
  for(const person of s.team){
   const parent=s.org?.[person.id]?.parent
   if(parent&&s.org[parent]?.rank==='팀장'&&get(parent))person.level=floorOf(get(parent))
  }
  s.leader=d.leader||''
  return
 }
 if(!a&&action==='place'){
  const guests=s.team.filter(t=>t.kind==='guest')
  const person=guests.find(t=>t.id===d.id)
  check(person,'직원을 다시 선택하세요.')
  const org=s.org??={}
  // Resolve implicit ranks the same way as the directory before the first manual save.
  const rank=t=>{
   if(org[t.id])return org[t.id].rank
   const director=t.provider==='codex'?'운영이사':t.provider==='agy'?'총괄이사':''
   if(!director)return t.chatVersion?'직원':'팀장'
   const first=(t.provider==='agy'&&guests.find(x=>x.provider==='agy'&&/neon/.test(x.config?.model)))||guests.find(x=>x.provider===t.provider)
   return t===first&&!Object.values(org).some(x=>x.rank===director)?director:'직원'
  }
  const role=rank(person)
  if(d.parent){
   const lead=guests.find(t=>t.id===d.parent)
   check(lead&&lead!==person&&rank(lead)==='팀장','배정할 팀장을 확인하세요.')
   // A drop onto a team is an explicit change of rank. Keep the tree flat:
   // transfer staff to the destination, and preserve any subordinate teams intact.
   for(const t of guests){
    const report=org[t.id]
    if(report?.parent!==person.id)continue
    if(report.rank==='팀장'){
     report.parent=''
    }else{
     report.parent=lead.id
     t.level=floorOf(lead)
    }
   }
   org[lead.id]??={rank:'팀장',parent:'',guide:''}
   org[person.id]={...org[person.id],rank:'직원',parent:lead.id,guide:org[person.id]?.guide||''}
   person.level=floorOf(lead)
  }else{
   check(validRoom(s,department(d.level)))
   if(role==='팀장'){
    for(const t of guests)if(org[t.id]?.parent===person.id)t.level=department(d.level)
   }else if(role==='직원'&&org[person.id]?.parent&&org[org[person.id].parent]?.rank==='팀장'){
    org[person.id].parent=''
   }
   person.level=department(d.level)
  }
  return
 }
 if(!a&&action==='move'){
  const person=s.team.find(t=>t.id===d.id)
  check(person&&validRoom(s,department(d.level)))
  if(person.kind==='guest')return boardAction(s,null,{action:'place',id:person.id,level:d.level})
  person.level=department(d.level);return
 }
 if(!a&&action==='note'){
  check(notes.length<60,'공유 문서는 최대 60개입니다.')
  notes.unshift({id:crypto.randomUUID(),project:clean(d.project,40),text:clean(d.text,2000),at:now});return
 }
 if(!a&&action==='forget'){
  s.notes=notes.filter(n=>n.id!==d.id);return
 }
 if(!a&&action==='new'){
  if(d.requestId!==undefined){
   check(typeof d.requestId==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(d.requestId))
   const prior=cards.find(x=>x.id===d.requestId)
   if(prior){
    check(prior.project===d.project.trim()&&prior.text===d.text.trim(),'이미 저장된 업무입니다. 목록을 다시 확인하세요.')
    return
   }
  }
  check(cards.length<60,'완료된 카드를 정리하세요. 최대 60건입니다.')
  const level=department(Number(d.level));check(validRoom(s,level))
  const load=t=>cards.filter(c=>c.assignee===t.id&&c.stage!=='done').length
  const candidates=s.team.filter(t=>available(t)&&floorOf(t)===level).sort((x,y)=>load(x)-load(y)||Number(y.kind==='guest')-Number(x.kind==='guest'))
  const assignee=d.assignee==='auto'?candidates.find(t=>t.id!==d.reviewer)?.id||'':d.assignee||''
  check(!(!assignee&&d.assignee==='auto'&&candidates.length),'자동 배정할 작성자가 없습니다. 검토자를 변경하세요.')
  check(!assignee||live(assignee),'담당자를 다시 선택하세요.')
  check(!d.reviewer||live(d.reviewer)&&d.reviewer!==assignee,'작성자와 다른 검토자를 선택하세요.')
  cards.unshift({id:d.requestId||crypto.randomUUID(),version:1,project:clean(d.project,40),text:clean(d.text,1500),level,assignee,reviewer:d.reviewer||'',stage:'todo',at:now,priority:!!d.priority})
  return
 }
 const c=cards.find(x=>x.id===d.id)
 check(c&&c.version===d.version)
 if(!a&&action===browserRecord){
  const entry=d.entry,person=s.team.find(x=>x.kind==='guest'&&x.id===entry.owner)
  check(person&&[c.author,c.assignee,c.reviewer].includes(person.id)&&c.stage!=='done','현재 참여 중인 업무를 선택하세요.')
  const events=c.browserEvents??=[]
  check(!events.some(x=>x.id===entry.id),'이미 기록했습니다.')
  const kind=({draft:'초안 입력',button:'버튼',link:'링크',search:'검색'})[entry.kind]
  const result=!entry.observed?'결과 미확인':entry.kind==='draft'?'입력 확인':'화면 변화 확인'
  check(events.length<40,'브라우저 기록이 40건에 도달했습니다.')
  events.push({id:entry.id,at:entry.at,text:[person.name,entry.origin,kind,result].join(' · ')})
  c.version++;c.at=now
  return
 }
 check(!c.run||(!a&&action==='delete'&&c.stage==='done'),'AI 실행 기록에서 처리하세요.')
 check(!a||a.id===c.assignee,'담당자만 처리할 수 있습니다.')
 if(!a&&action==='reviewer'){
  check(['todo','doing'].includes(c.stage)&&(!d.reviewer||live(d.reviewer)&&d.reviewer!==c.assignee),'작성자와 다른 검토자를 선택하세요.')
  c.reviewer=d.reviewer||''
 }else if(!a&&action==='assign'){
  const target=live(d.assignee)
  check(target&&c.stage!=='done'&&c.stage!=='approve'&&(c.stage==='review'?target.id!==c.author:target.id!==c.reviewer))
  c.assignee=target.id
  if(c.stage==='doing')c.stage='todo'
 }else if(action==='start'&&c.stage==='todo'&&c.assignee)c.stage='doing'
 else if(action==='submit'&&c.stage==='doing'){
  c.result=clean(d.text,4000);c.author=c.assignee
  if(c.reviewer&&get(c.reviewer)){c.assignee=c.reviewer;c.stage='review'}
  else c.stage='approve'
 }else if(action==='review'&&c.stage==='review'&&c.assignee){
  c.feedback=clean(d.text,1500);c.stage='approve'
 }else if(action==='return'&&(c.stage==='review'&&c.assignee||!a&&c.stage==='approve')){
  c.feedback=clean(d.text,1500);c.assignee=get(c.author)?.id||'';c.stage='todo'

 }else if(!a&&action==='approve'&&c.stage==='approve')c.stage='done'
 else if(!a&&action==='delete'&&c.stage==='done'){s.cards=cards.filter(x=>x!==c);return}
 else if(!a&&action==='priority')c.priority=!c.priority
 else check(false)
 c.version++;c.at=now
}
