import {floorOf,available} from './board.js'
const roles=['','기획','개발','검토','비서']
const check=(ok,msg='이미 처리됐거나 만료된 메시지예요.')=>{if(!ok)throw Error(msg)}
const alive=(a)=>a.kind==='guest'&&available(a)
const eligible=a=>!['codex','agy'].includes(a.provider)||a.chatVersion===1
function findRole(s,role,skip){
 return s.team.filter(a=>alive(a)&&eligible(a)&&a.id!==skip&&(a.role.includes(role)||roles[a.level===3?3:floorOf(a)]===role||role==='검토'&&/검토|검수|품질|qa/i.test(a.name+a.role)))
 .sort((a,b)=>Number(!!b.chatVersion)-Number(!!a.chatVersion)||Number(b.role.includes(role))-Number(a.role.includes(role)))[0]
}
function next(s,root,target,stage){
 root.chat={...root.chat,stage,target,status:'waiting',at:Date.now()}
}
// One message, with a separate state machine for each confirmed recipient.
export function forMember(root,id){
 if(!root?.broadcast)return root
 const chat=root.broadcast.find(c=>c.target===id)
 if(!chat)return null
 const {broadcast,...message}=root
 return {...message,chat}
}
export function routeMention(s,root,d){
 if(d.broadcast){
  const ids=d.broadcast
  check(!root.to&&!d.engine&&!d.testSeat&&Array.isArray(ids)&&ids.length>0&&ids.length<=s.team.length&&new Set(ids).size===ids.length,'수신 직원을 확인하세요.')
  root.broadcast=ids.map(target=>{
   const a=s.team.find(m=>m.id===target)
   check(a&&alive(a)&&eligible(a)&&(!['codex','agy'].includes(a.provider)||a.config),'직원 연결이 바뀌었어요. 다시 확인해 주세요.')
   return {target,engine:'guest',role:a.role,label:a.name,status:'waiting',at:Date.now(),stage:'draft',attendance:d.attendance===true}
  })
  return
 }
 const name=root.text.match(/^@([^\s,!?，。]+)/)?.[1]
 if(!name||root.to||['전체','all'].includes(name.toLowerCase()))return
 const role=roles.includes(name)
 const exact=s.team.find(a=>a.name.toLowerCase()===name.toLowerCase())
 const alias={chatgpt:'codex',codex:'codex',gemini:'agy','제미나이':'agy','챗지피티':'codex'}[name.toLowerCase()]
 const service=alias&&s.team.find(a=>alive(a)&&a.chatVersion&&a.provider===alias)
 if(d.testSeat)check(exact?.id===d.testSeat&&alive(exact)&&eligible(exact)&&['codex','agy'].includes(exact.provider)&&exact.config,'직원 연결이 변경됐어요. 다시 확인하세요.')
 const member=d.testSeat?exact:service||exact||role&&findRole(s,name)
 const engine=role&&['device','api'].includes(d.engine)?d.engine:null
 const target=engine?'instant-'+engine:member?.id
 const wantsReview=d.review===true&&(name==='기획'||!!member?.chatVersion)
 const partner=member?.chatVersion&&s.team.find(a=>alive(a)&&a.chatVersion&&a.provider!==member.provider&&a.id!==target)
 const reviewer=wantsReview?(engine?target:partner?.id||findRole(s,'검토',target)?.id):null
 root.chat={role:role?name:member?.role||name,reviewer:reviewer||null,reviewRequested:!!wantsReview,engine:engine||'guest',label:engine?String(d.label||'').slice(0,60):member?.name||name}
 next(s,root,target,'draft')
 if(!engine&&(!member||!alive(member)||!eligible(member)))root.chat.status=member?.kind==='remote'||name==='ChatGPT'?'scheduled':'offline'
}
export function chatQuestion(s,root){
 const c=root.chat
 if(c.attendance)return {...root,text:root.text+'\n출석 확인 요청입니다. '+c.label+' 이름으로 출석 여부만 한 줄로 답하세요.'}
 if(c.stage!=='review')return root
 const draft=s.log.find(x=>x.replyTo===root.id&&x.phase==='draft')
 return {...root,text:'다음 초안을 검토하고 개선점을 답하세요. 추가 인계는 하지 마세요.\n요청\n'+root.text+'\n초안\n'+(draft?.text||'')}
}
export function pending(root,id){
 const c=root.chat
 return c&&c.target===id&&['waiting','working'].includes(c.status)&&Date.now()-c.at<(c.status==='working'?180000:86400000)
}
export function begin(s,d,actor){
 const root=forMember(s.log.find(x=>x.id===d.id),actor?.id),c=root?.chat
 check(c&&pending(root,actor?.id||'instant-'+d.engine)&&c.status==='waiting'&&c.stage===d.stage)
 c.status='working';c.at=Date.now()
 return {text:chatQuestion(s,root).text,role:c.stage==='review'?'검토':c.role}
}
export function answer(s,root,a,text,stage){
 const c=root.chat
 check(pending(root,a.id)&&c.stage===stage)
 const review=c.stage==='review'
 const item={id:crypto.randomUUID(),name:a.name,pic:a.pic,from:a.id,time:Date.now(),text,replyTo:root.id,phase:c.stage,to:''}
 if(a.kind==='guest')a.lastReplyAt=item.time
 s.log.push(item)
 if(!review&&c.reviewer){
  next(s,root,c.reviewer,'review')
  const person=s.team.find(x=>x.id===c.target)
  if(c.engine==='guest'&&(!person||!alive(person)))root.chat.status='offline'
  else if(person)root.chat.label=person.name
 }else{c.status='done';c.at=Date.now()}
 return {review:root.chat.stage==='review'&&root.chat.status==='waiting',text:item.text}
}
export function finish(s,d,actor){
 const root=forMember(s.log.find(x=>x.id===d.id),actor?.id),c=root?.chat
 check(c&&c.status==='working'&&c.stage===d.stage&&c.target===(actor?.id||'instant-'+d.engine))
 if(d.failed){
  c.status='failed'
  if(['missing','auth','model','timeout','network','quota','empty','output'].includes(d.reason))c.failure=d.reason
  return {}
 }
 check(typeof d.text==='string'&&d.text.trim().length>0)
 const raw=d.text.trim()
 const text=d.clipped||raw.length>5000?raw.slice(0,4960).replace(/[\uD800-\uDBFF]$/,'')+'\n[분량 초과 · 일부만 표시]':raw
 return answer(s,root,actor||{id:c.target,name:(c.stage==='review'?'검토':c.role)+' · '+c.label,pic:c.stage==='review'?3:0},text,d.stage)
}
export function trimChat(s){
 while(s.log.length>100){
  const id=s.log[0].replyTo||s.log[0].id
  s.log=s.log.filter(x=>x.id!==id&&x.replyTo!==id)
 }
}
