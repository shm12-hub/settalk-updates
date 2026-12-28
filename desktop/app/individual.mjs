import {pcSeat} from './worker/staff-models.js'
// One independently scheduled policy per office and employee. Persist inside the desk transaction.
import {researchPlan} from './research.mjs'
import {imageList} from './integrations.mjs'
import {randomUUID} from 'node:crypto'
const requireValue=(v,msg)=>{if(!v)throw Error(msg)}
const same=(r,d)=>r.scope===d.scope&&r.owner===d.owner
const running=(jobs,r)=>jobs.find(j=>!j.closed&&j.individual&&same(j,r))
const cli=a=>pcSeat(a.provider)
// Use local calendar days, including midnight-crossing windows and DST changes.
export function nextWindow(r,now){
 const date=new Date(now),h=date.getHours()
 const full=r.dailyRuns&&r.runDay===date.toDateString()&&r.runs>=r.dailyRuns
 if(full)date.setHours(24,0,0,0)
 if(!r.hours)return +date
 const [start,end]=r.hours,hour=full?0:h
 if(start<end?hour>=start&&hour<end:hour>=start||hour<end)return +date
 date.setHours(hour>=start?start+24:start,0,0,0)
 return +date
}
export function individualDesk({read,write,step,clean,account}){
 const list=()=>JSON.parse(read('individual')||'[]')
 const save=rows=>write('individual',JSON.stringify(rows))
 function launch(r,people,jobs,now){
  const office=people[r.scope],owner=office.staff.find(a=>a.id===r.owner)
  const planner=office.staff.find(a=>a.id===r.planner)
  requireValue(owner&&planner,'직원 또는 계획 담당자 연결을 확인하세요.')
  requireValue(!running(jobs,r),'이전 업무가 진행 중이에요.')
  requireValue(jobs.filter(j=>!j.closed).length<12,'진행 중인 업무가 많아요.')
  requireValue(!office.off&&owner.online&&planner.online,'직원 접속 대기')
  requireValue(!owner.busy&&!planner.busy&&!jobs.some(j=>j.tasks.some(t=>t.call&&[owner.account,planner.account].includes(t.call.account))),'다른 업무 종료 대기')
  const config=r.model?planner.options.find(x=>x.model===r.model):null
  requireValue(!r.model||config,'계획 모델을 다시 선택하세요.')
  if(r.post)requireValue(r.accountId===account()?.id&&r.images.length,'Instagram 계정과 남은 사진을 확인하세요.')
  const j={id:randomUUID(),source:'individual',individual:true,scope:r.scope,owner:r.owner,ownerName:owner.name,
   research:r.research,saveResult:r.saveResult,chief:r.planner,planConfig:config,spaces:[r.scope],goal:r.goal,criteria:r.criteria,peers:r.peers,
   approval:r.approval===true,review:!!r.review,isolate:!!r.review,continuous:r.continuous,previous:r.continuous||r.carry?r.previous:'',reference:r.reference,
   post:r.post?{accountId:r.accountId,image:r.images[0],revision:r.revision}:null,
   memo:read('memo'),used:0,cap:r.review||r.continuous?48:8,at:now,rev:0,tasks:[step(r.scope,r.goal,[],0)]}
  jobs.push(j)
  r.revision=randomUUID();r.delays=0;r.last=now;r.lastJob=j.id;r.issue='';r.next=r.enabled&&!r.continuous?now+r.minutes*60000:0
 }
 function command(d,people,jobs){
  const rows=list(),r=rows.find(x=>same(x,d)),now=Date.now()
  requireValue([0,1].includes(d.scope)&&typeof d.owner==='string','직원을 선택하세요.')
  requireValue((r?.revision||0)===d.revision,'설정이 바뀌었어요. 다시 열어 주세요.')
  const office=people[d.scope]
  if(d.op==='individual-save'){
   const owner=office.staff.find(a=>a.id===d.owner),planner=office.staff.find(a=>a.id===d.planner)
   requireValue(owner&&planner&&(owner===planner||cli(planner)&&planner.model),'같은 사무실의 계획 담당자를 선택하세요.')
   requireValue(d.model===''||planner.options.some(x=>x.model===d.model),'사용 가능한 계획 모델을 선택하세요.')
   requireValue([15,30,60,120,240,480,1440].includes(d.minutes),'실행 간격을 확인하세요.')
   const continuous=d.continuous===true,post=d.post===true,review=post||continuous||d.review===true
   requireValue(!running(jobs,d),'진행 중인 업무를 먼저 마치거나 중지하세요.')
   requireValue(!(post&&d.approval),'대표 결재 대기와 자동 게시를 동시에 켤 수 없어요.')
   if(post)requireValue(d.scope===0&&d.accountId&&d.accountId===account()?.id,'수익 사무실에서 Instagram 계정을 확인하세요.')
   if(review)requireValue(office.staff.some(a=>cli(a)&&a.model&&a.id!==owner.id&&a.id!==planner.id),'작성자와 계획자를 제외한 별도 PC 검토 직원이 필요해요.')
   const research=researchPlan(d.research?.kind,d.research?.query,d.research||{})
   requireValue(!research||!post&&!continuous,'실시간 조사는 간격 예약 또는 수동 실행에서 사용하세요. 자동 게시와 함께 사용할 수 없습니다.')
   const sameInputs=r&&JSON.stringify(r.research)===JSON.stringify(research)&&d.goal.trim()===r.goal&&(d.criteria||'').trim()===r.criteria&&(d.reference||'').trim()===r.reference
   const hours=d.hours??null,dailyRuns=d.dailyRuns??0
   requireValue(!hours||Array.isArray(hours)&&hours.length===2&&hours[0]!==hours[1]&&hours.every(h=>Number.isInteger(h)&&h>=0&&h<=23),'자동 시작 시간대를 확인하세요.')
   requireValue(Number.isInteger(dailyRuns)&&dailyRuns>=0&&dailyRuns<=1440,'하루 자동 실행은 0~1440회로 설정하세요.')
   const row={...r,hours,dailyRuns,digest:sameInputs?r.digest:undefined,research,saveResult:d.saveResult===true,scope:d.scope,owner:d.owner,name:owner.name,planner:d.planner,model:d.model,minutes:d.minutes,
    approval:d.approval===true,review,continuous,post,accountId:post?d.accountId:'',images:post?imageList(d.images):[],
    carry:d.carry===true,previous:(continuous||d.carry===true)&&r?.goal===d.goal&&r.planner===d.planner?r.previous:'',reference:d.reference?.trim()?clean(d.reference,8000):'',
    goal:clean(d.goal,1000),criteria:d.criteria?.trim()?clean(d.criteria,400):'',peers:d.peers===true,
    enabled:d.enabled===true,delays:0,issue:'',revision:randomUUID(),next:d.enabled===true?now+(continuous?0:d.minutes*60000):0}
   if(row.enabled)row.next=nextWindow(row,row.next)
   if(r)Object.assign(r,row)
   else rows.push(row)
  }else{
   requireValue(r,'설정을 먼저 저장하세요.')
   if(d.op==='individual-run')launch(r,people,jobs,now)
   else if(d.op==='individual-stop'||d.op==='individual-delete'){
    r.enabled=false;r.next=0;r.issue='';delete r.hold
    const j=running(jobs,r)
    if(j){j.closed='취소';j.stop=now;for(const t of j.tasks)delete t.call}
    if(d.op==='individual-delete')rows.splice(rows.indexOf(r),1)
   }else throw Error('지원하지 않는 작업이에요.')
   r.revision=randomUUID()
  }
  save(rows)
 }
 const due=now=>list().some(r=>r.enabled&&r.next>0&&r.next<=now)
 function tick(now,people,jobs){
  const rows=list()
  for(const r of rows.filter(x=>x.enabled&&x.next>0&&x.next<=now).sort((a,b)=>a.next-b.next)){
   try{
    const next=nextWindow(r,now)
    if(next>now){r.next=next;r.issue='자동 시작 시간 또는 하루 횟수 대기';continue}
    launch(r,people,jobs,now)
    const day=new Date(now).toDateString()
    r.runs=r.runDay===day?(r.runs||0)+1:1;r.runDay=day
    if(r.next)r.next=nextWindow(r,r.next)
   }
   catch(e){
    r.issue=e.message
    if(/접속 대기|종료 대기|진행 중|업무가 많/.test(r.issue)){
     r.delays=(r.delays||0)+1
     r.next=now+Math.min(15,2**Math.min(4,r.delays-1))*60000
    }else{r.enabled=false;r.next=0;r.revision=randomUUID()}
   }
  }
  save(rows)
 }
 function finish(j,issue=''){
  const rows=list(),r=rows.find(x=>same(x,j)&&x.lastJob===j.id)
  if(!r)return
  if(!issue&&j.digest)r.digest=j.digest
  if(!issue&&j.closed!=='변경 없음'&&(r.continuous||r.carry))r.previous=j.tasks.at(-1).result?.slice(0,1200)||''
  if(!issue&&j.post){
   r.images.shift()
   if(!r.images.length){r.enabled=false;r.next=0;issue='사진을 모두 게시했어요.'}
  }
  if(issue){r.enabled=false;r.next=0;r.issue=issue}
  else if(r.enabled&&r.continuous)r.next=Date.now()
  if(!issue&&r.enabled&&!r.continuous&&(!r.next||r.next<=Date.now()))r.next=Date.now()+r.minutes*60000
  if(!issue)r.issue=''
  if(r.next)r.next=nextWindow(r,r.next)
  delete r.hold
  r.delays=0;r.revision=randomUUID()
  save(rows)
 }
 // Reflect blocked runs in the same transaction as their task updates.
 function reconcile(jobs){
  if(!jobs.some(j=>j.individual))return
  const rows=list()
  let changed=false
  for(const r of rows){
   if(!r.enabled)continue
   const j=running(jobs,r)
   if(!j||j.id!==r.lastJob)continue
   const failed=j.tasks.find(t=>t.problem)
   const reason=failed?'예약 보류 · '+failed.problem:j.pause?'예약 보류 · 업무 일시 정지':j.approval&&j.tasks.every(t=>t.phase===5)?'대표 결재 대기':''
   if(reason&&(!r.hold||r.issue!==reason)){
    r.hold=true;r.issue=reason;r.next=0
   }else if(!reason&&r.hold){
    delete r.hold;r.issue='';r.next=r.continuous?0:Date.now()+r.minutes*60000
   }else continue
   r.delays=0;r.revision=randomUUID();changed=true
  }
  if(changed)save(rows)
 }
 function skip(j){
  const rows=list(),r=rows.find(x=>same(x,j)&&x.lastJob===j.id)
  requireValue(r?.enabled&&r.hold&&!j.post&&!j.pause&&j.tasks.some(t=>t.problem)&&!j.tasks.some(t=>t.call),'실행 상태를 확인하세요.')
  j.closed='회차 건너뜀';j.stop=Date.now()
  r.next=j.stop+r.minutes*60000;r.issue='';r.delays=0;delete r.hold;r.revision=randomUUID()
  save(rows)
 }
 return {list,due,tick,command,finish,reconcile,skip}
}
