import {guard} from './sensitive.mjs'
import {randomUUID} from 'node:crypto'
function requireValue(ok,message='스킬 정보를 확인하세요.'){
 if(!ok)throw Error(message)
}
function field(value,max){
 requireValue(typeof value==='string'&&value.trim()&&value.length<=max,'이름, 작업 방법, 검수 기준을 길이에 맞게 채워 주세요.')
 return guard(value.trim())
}
export function library(raw){
 return raw?JSON.parse(raw):{revision:0,items:[]}
}
function fresh(lib,d){
 requireValue(d.skillsRevision===lib.revision,'스킬이 변경됐어요. 스킬 창을 다시 열어 확인해 주세요.')
}
export function editSkills(lib,d,people){
 fresh(lib,d)
 const items=lib.items.slice()
 const i=items.findIndex(s=>s.id===d.skillId)
 if(d.skillId!==undefined||d.op==='skill-delete')requireValue(i>=0,'스킬을 찾을 수 없어요.')
 if(d.op==='skill-delete')items.splice(i,1)
 else{
  requireValue(i>=0||items.length<24,'최대 24개까지 저장할 수 있어요.')
  const name=field(d.name,32).replace(/\s+/g,' ')
  const key=v=>v.normalize('NFKC').toLowerCase()
  requireValue(!items.some((s,k)=>k!==i&&key(s.name)===key(name)),'이미 등록된 이름이에요.')
  const preferred=d.preferred??''
  requireValue(preferred===''||people.some((p,k)=>p.staff.some(a=>k+':'+a.id===preferred)),'우선 담당자를 다시 선택하세요.')
  items[i<0?items.length:i]={id:d.skillId??randomUUID(),name,preferred,method:field(d.method,800),criteria:field(d.criteria,300)}
 }
 return {revision:lib.revision+1,items}
}
export function selectSkills(lib,d){
 requireValue(Array.isArray(d.skillIds)&&d.skillIds.length<=3&&new Set(d.skillIds).size===d.skillIds.length,'서로 다른 스킬을 최대 3개 선택하세요.')
 fresh(lib,d)
 return d.skillIds.map(id=>{
  const item=lib.items.find(s=>s.id===id)
  requireValue(item,'삭제된 스킬이에요.')
  for(const value of [item.name,item.method,item.criteria])guard(value)
  return item
 })
}
