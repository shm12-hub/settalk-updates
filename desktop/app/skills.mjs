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
  requireValue(i>=0||items.length<100,'최대 100개까지 저장할 수 있어요.')
  const name=field(d.name,32).replace(/\s+/g,' ')
  const key=v=>v.normalize('NFKC').toLowerCase()
  requireValue(!items.some((s,k)=>k!==i&&key(s.name)===key(name)),'이미 등록된 이름이에요.')
  requireValue(typeof d.method==='string'&&Buffer.byteLength(d.method)<=16384,'스킬은 16KB까지입니다.')
  const preferred=d.preferred??''
  requireValue(preferred===''||people.some((p,k)=>p.staff.some(a=>k+':'+a.id===preferred)),'우선 담당자를 다시 선택하세요.')
  items[i<0?items.length:i]={id:d.skillId??randomUUID(),name,preferred,method:field(d.method,16384),criteria:field(d.criteria,300)}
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

import fs from 'node:fs'
import path from 'node:path'
export function skillFile(root,slug,item){
 requireValue(/^[a-z0-9][a-z0-9_-]{0,55}$/.test(slug),'영문 소문자·숫자·하이픈으로 이름을 입력하세요.')
 const dir=path.join(root,slug),file=path.join(dir,'SKILL.md')
 for(const folder of [root,dir]){
  if(item&&!fs.existsSync(folder))fs.mkdirSync(folder,{mode:0o700})
  requireValue(fs.lstatSync(folder).isDirectory(),'링크 폴더는 허용하지 않습니다.')
 }
 if(item){
  requireValue(Buffer.byteLength(item.method)<=16384)
  const header='---\nname: '+JSON.stringify(item.name)+'\ndescription: '+JSON.stringify(item.criteria)+'\n---\n'
  fs.writeFileSync(file,guard(header+item.method),{mode:0o600,flag:'wx'})
  return {slug}
 }
 const stat=fs.lstatSync(file)
 requireValue(stat.isFile()&&stat.nlink===1&&stat.size<=20000)
 const raw=guard(fs.readFileSync(file,'utf8')).replaceAll('\r\n','\n')
 const match=/^---\n([\s\S]*?)\n---\n([\s\S]+)$/.exec(raw)
 requireValue(match,'SKILL.md 헤더를 확인하세요.')
 const meta={}
 for(const line of match[1].split('\n')){
  const pair=/^(name|description):\s*(.+)$/.exec(line)
  if(pair)meta[pair[1]]=pair[2].startsWith('"')?JSON.parse(pair[2]):pair[2].replace(/^'|'$/g,'')
 }
 requireValue(Buffer.byteLength(match[2])<=16384)
 return {name:field(meta.name,32),criteria:field(meta.description,300),method:field(match[2],16384)}
}

// Resolve only explicit references in the owner's current request, never in model output.
export function skillReferences(lib,text){
 const selected=[]
 for(const m of String(text).matchAll(/\/\[([^\]\n]{1,32})#([\da-f]{8}):(\d+)\]/g)){
  const matches=lib.items.filter(s=>s.id.startsWith(m[2])&&s.name.replaceAll(']','')===m[1])
  requireValue(matches.length===1&&lib.revision===Number(m[3]),'스킬이 변경됐어요. 다시 선택하세요.')
  if(!selected.includes(matches[0]))selected.push(matches[0])
 }
 return selectSkills(lib,{skillsRevision:lib.revision,skillIds:selected.map(s=>s.id)})
}
