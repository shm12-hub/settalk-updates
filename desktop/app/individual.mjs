// One independently scheduled policy per office and employee. Persist inside the desk transaction.
import {randomUUID} from 'node:crypto'
const requireValue=(v,msg)=>{if(!v)throw Error(msg)}
const same=(r,d)=>r.scope===d.scope&&r.owner===d.owner
const running=(jobs,r)=>jobs.find(j=>!j.closed&&j.individual&&same(j,r))
const cli=a=>['agy','codex'].includes(a.provider)
export function individualDesk({read,write,step,clean}){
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
  const j={id:randomUUID(),source:'individual',individual:true,scope:r.scope,owner:r.owner,ownerName:owner.name,
   chief:r.planner,planConfig:config,spaces:[r.scope],goal:r.goal,criteria:r.criteria,peers:r.peers,
   memo:read('memo'),used:0,cap:8,at:now,rev:0,tasks:[step(r.scope,r.goal,[],0)]}
  jobs.push(j)
  r.last=now;r.lastJob=j.id;r.issue='';r.next=r.enabled?now+r.minutes*60000:0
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
   const row={...r,scope:d.scope,owner:d.owner,name:owner.name,planner:d.planner,model:d.model,minutes:d.minutes,
    goal:clean(d.goal,1000),criteria:d.criteria?.trim()?clean(d.criteria,400):'',peers:d.peers===true,
    enabled:d.enabled===true,issue:'',revision:randomUUID(),next:d.enabled===true?now+d.minutes*60000:0}
   if(r)Object.assign(r,row)
   else rows.push(row)
  }else{
   requireValue(r,'설정을 먼저 저장하세요.')
   if(d.op==='individual-run')launch(r,people,jobs,now)
   else if(d.op==='individual-stop'||d.op==='individual-delete'){
    r.enabled=false;r.next=0;r.issue=''
    const j=running(jobs,r)
    if(j){j.closed='취소';j.stop=now;for(const t of j.tasks)delete t.call}
    if(d.op==='individual-delete')rows.splice(rows.indexOf(r),1)
   }else throw Error('지원하지 않는 작업이에요.')
   r.revision=randomUUID()
  }
  save(rows)
 }
 const due=now=>list().some(r=>r.enabled&&r.next<=now)
 function tick(now,people,jobs){
  const rows=list()
  for(const r of rows.filter(x=>x.enabled&&x.next<=now).sort((a,b)=>a.next-b.next)){
   try{launch(r,people,jobs,now)}
   catch(e){r.issue=e.message;r.next=now+60000}
  }
  save(rows)
 }
 return {list,due,tick,command}
}
