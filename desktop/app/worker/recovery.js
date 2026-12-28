import {pcSeat} from './staff-models.js'
import {available} from './board.js'
export const issues=new Map([
 ['auth','로그인 만료 · PC에서 다시 로그인하세요.'],
 ['quota','사용량 제한 · 할당량을 확인하세요.'],
 ['model','모델 설정 오류 · 지원 모델을 선택하세요.'],
 ['missing','CLI 설치 또는 경로를 확인하세요.'],
 ['timeout','응답 시간 초과'],
 ['offline','PC 직원 미접속'],
 ['network','네트워크 연결 실패'],
 ['empty','응답이 비어 있습니다.'],
 ['run','CLI 실행 실패 · PC 연결을 확인하세요.']
])
export function recover(s,m,code){
 m.issue=issues.get(code)||issues.get('run')
 const p=s.pilot,t=p?.steps[m.index]
 if(!p||p.id!==m.project||p.archived||p.approved||s.off||!t?.crew||t.request!==m.id||m.covered||m.parent||m.consulted||!['초안','교차 검토'].includes(m.phase)||!['timeout','offline','network','empty'].includes(code))return false
 const a=s.team.find(x=>x.id===m.to)
 if(!pcSeat(a?.provider))return false
 const eligible=new Set(p.steps.flatMap(x=>[x.crew?.writer,x.crew?.reviewer]))
 const exclude=new Set([t.id,m.to,m.from,...Object.values(t.authors||{})])
 const pool=s.team.filter(x=>eligible.has(x.id)&&!exclude.has(x.id)&&x.provider===a.provider&&x.chatVersion===1&&available(x))
 const load=x=>s.huddle.filter(y=>y.to===x.id&&['작성 중','대기','질문 중'].includes(y.status)).length
 const b=pool.sort((x,y)=>load(x)-load(y))[0]
 if(!b)return false
 m.covered=a.name;m.handoff=m.issue;delete m.issue
 m.to=b.id;m.recipient=b.name;m.status='대기';m.time=Date.now();delete m.at
 return true
}
