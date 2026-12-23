// Resolve external account owners separately from local CLI writers.
export function channelOf(a){
 if(a.kind!=='guest'||a.provider!=='browser'||a.chatVersion)return
 const n=(a.initialName||a.name).replace(/[\s·_-]/g,'')
 if(/^(네이버|naver)?(버드|bird)$/i.test(n))return '네이버 블로그'
 if(/^(제미나이|gemini)(에이전트|agent)?$/i.test(n))return '구글 블로그'
 if(/^(뮤즈|muse|박춘수)$/i.test(n))return '인스타그램'
}
export function channelDefaults(s){
 const saved=s.pipelineDefaults
 if(!saved?.teams||saved.channelVersion)return saved
 return {...saved,teams:saved.teams.map((t,i)=>{
  const label=[null,'네이버 블로그','구글 블로그','인스타그램'][i]
  const owner=label&&s.team.find(a=>channelOf(a)===label)
  return owner?{...t,id:owner.id}:t
 })}
}

// Floor 3 remains readable for older desktop clients. Its work belongs to management.
export const department=n=>n===3?4:n===7?2:n
export function channelFloor(a){
 if(a.level===8||a.level>=10)return a.level
 const label=channelOf(a)
 return label==='구글 블로그'?2:label==='네이버 블로그'?2:label==='인스타그램'?6:department(a.level)
}
export function mergeDepartments(s){
 if(s.channelLayout===1)return false
 const changed=new Map()
 for(const a of s.team){
  const next=channelFloor(a)
  if(next!==a.level){a.level=next;changed.set(a.id,next)}
 }
 for(const a of s.team){
  const parent=s.org?.[a.id]?.parent
  if(parent&&s.org[parent]?.rank==='팀장'&&changed.has(parent))a.level=changed.get(parent)
 }
 for(const c of s.cards||[]){
  c.level=department(c.level)
 }
 s.channelLayout=1
 if(changed.size)s.staffVersion=(s.staffVersion||0)+1
 return true
}
