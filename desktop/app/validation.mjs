import {validAreaNames,validRoom} from './worker/board.js'
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const str=x=>typeof x==='string'
const rows=(list,test=()=>true)=>Array.isArray(list)&&list.every(x=>obj(x)&&test(x))
const check=(ok,section)=>{if(!ok)throw Error('백업의 '+section+' 형식을 확인하세요. 기존 기록은 변경되지 않았어요.')}
const unique=list=>new Set(list.map(x=>x.id)).size===list.length
function development(p,active){
 check(obj(p)&&str(p.id)&&str(p.goal)&&rows(p.steps,t=>str(t.label)&&str(t.owner)&&(t.answer==null||str(t.answer))),'개발 단계')
 check(Number.isInteger(p.index)&&p.index>=0&&p.index<p.steps.length,'개발 진행 위치')
 for(const [index,t] of p.steps.entries())if(t.type==='audit'){
  check(Number.isInteger(t.source)&&t.source>=0&&t.source<index&&p.steps[t.source].type!=='audit'&&p.steps[t.source].owner!==t.owner,'독립 검증')
 }
 if(p.lead){
  check(str(p.lead)&&p.steps[0].type==='plan'&&p.steps.every(t=>['plan','work','review','final','audit'].includes(t.type)&&(!t.roster||Array.isArray(t.roster)&&t.roster.every(str))),'총괄 배정')
  const t=p.steps[p.index]
  if(active&&['plan','review'].includes(t.type)&&t.request)check(Array.isArray(t.roster),'총괄 명단')
 }else check(p.steps.length>=4&&p.steps.slice(4).every(t=>['audit','final'].includes(t.type)),'직접 배정')
}
function project(p){
 check(obj(p)&&str(p.id)&&str(p.title)&&rows(p.steps,t=>str(t.name)&&str(t.status)&&(!t.slides||rows(t.slides))&&(!t.crew||obj(t.crew)))&&[6,7].includes(p.steps.length),'수익 프로젝트')
 if(p.channelRecords!=null)check(obj(p.channelRecords)&&Object.entries(p.channelRecords).every(([i,r])=>
  ['1','2','3'].includes(i)&&obj(r)&&str(r.url)&&r.url.startsWith('https://')&&r.url.length<=1800&&Number.isSafeInteger(r.at)),'채널별 게시 기록')
 if(p.flow!=null)check(obj(p.flow),'수익 진행 정보')
 if(p.evidence!=null)check(obj(p.evidence)&&rows(p.evidence.rows),'출처')
}
export function validate(s,dev){
 check(obj(s)&&str(s.title)&&!!s.devOffice===dev,'사무실')
 if(s.areaNames!==undefined)check(validAreaNames(s.areaNames),'배정 구역 이름')
 if(s.officeGuide!==undefined)check(str(s.officeGuide)&&s.officeGuide.length<=1500,'사무실 지침')
 if(s.roomGuides!==undefined)check(obj(s.roomGuides)&&Object.entries(s.roomGuides).every(([n,g])=>validRoom(s,+n)&&str(g)&&g.length<=1500),'팀 지침')
 check(Array.isArray(s.team)&&s.team.every(a=>!a?.level||[3,7].includes(a.level)||validRoom(s,a.level)),'직원 소속')
 if(s.areaVersion!==undefined)check(Number.isSafeInteger(s.areaVersion)&&s.areaVersion>=0,'배정 구역 버전')
 check(rows(s.team,a=>str(a.id)&&str(a.name)&&str(a.role)&&(!a.catalog||rows(a.catalog))&&(!a.lessons||rows(a.lessons)))&&unique(s.team),'직원')
 check(rows(s.log,m=>str(m.id)&&str(m.text)&&(!m.chat||obj(m.chat))),'대화')
 check(rows(s.jobs,j=>str(j.id)&&str(j.goal)&&rows(j.members)),'업무')
 if(s.cards!==undefined)check(rows(s.cards,c=>str(c.id)&&str(c.project)&&str(c.text)&&['todo','doing','review','approve','done'].includes(c.stage))&&unique(s.cards),'업무 카드')
 if(s.notes!==undefined)check(rows(s.notes,n=>str(n.id)&&str(n.text)&&str(n.project)),'공유 문서')
 for(const c of s.cards||[])if(c.browserEvents!==undefined){
  const events=c.browserEvents
  check(rows(events,e=>str(e.id)&&Number.isSafeInteger(e.at)&&str(e.text))&&unique(events)&&events.length<=40,'업무 카드 브라우저 기록')
 }
 if(s.huddle!==undefined)check(rows(s.huddle,m=>str(m.id)&&str(m.status)&&str(m.body))&&unique(s.huddle),'협업 대화')
 if(s.org!=null)check(obj(s.org)&&Object.values(s.org).every(obj),'조직도')
 if(s.pipelineDefaults?.teams!=null)check(rows(s.pipelineDefaults.teams),'채널 담당자')
 if(s.pilot!=null){check(!dev,'사무실 구분');project(s.pilot)}
 if(s.reports!==undefined){check(rows(s.reports)&&(!dev||!s.reports.length),'보고서');s.reports.forEach(project)}
 if(s.development!=null){check(dev&&Array.isArray(s.huddle),'개발 업무');development(s.development,true)}
 if(s.devHistory!==undefined){check(rows(s.devHistory)&&(dev||!s.devHistory.length),'개발 기록');for(const p of s.devHistory)development(p,false)}
}
