import path from 'node:path'
import {guard} from './sensitive.mjs'

const terms=goal=>[...new Set(goal.toLowerCase().match(/[\p{L}\p{N}_.-]{2,}/gu)||[])].slice(0,20)
const score=(value,words)=>words.reduce((n,w)=>n+Number(value.includes(w)),0)
const isTest=name=>/\.(test|spec)\.[cm]?js$/i.test(name)

// Local selection only. Ignore credentials, links and unreadable files before ranking.
export function relevant(list,goal,changed,read){
 const words=terms(goal),rows=[],pending=new Set(changed)
 const weight=name=>score(name.toLowerCase(),words)*6+(pending.has(name)?4:0)
 let size=0
 for(const name of list.slice().sort((a,b)=>weight(b)-weight(a))){
  if(size>=12000000||rows.length>=600)break
  try{
   const text=read(name)
   if(text==null)continue
   size+=Buffer.byteLength(text)
   rows.push({name,text,points:weight(name)+score(text.toLowerCase(),words)})
  }catch{}
 }
 rows.sort((a,b)=>b.points-a.points)
 const primary=rows.find(r=>r.points&&!isTest(r.name)&&!r.name.endsWith('package.json'))
 if(!primary)return []
 const stem=path.posix.parse(primary.name).name
 for(const row of rows){
  if(row===primary)continue
  if(isTest(row.name)&&path.posix.basename(row.name).startsWith(stem+'.'))row.points+=12
  if(row.text.includes('/'+stem+'.')||primary.text.includes('/'+path.posix.basename(row.name)))row.points+=3
 }
 const result=[primary.name]
 let total=Buffer.byteLength(primary.text)
 for(const r of rows.sort((a,b)=>b.points-a.points)){
  const bytes=Buffer.byteLength(r.text)
  if(r!==primary&&r.points&&result.length<8&&total+bytes<450000){
   result.push(r.name);total+=bytes
  }
 }
 return result
}

export function contextFiles(map,goal,budget=26000){
 const words=terms(goal),items=Object.entries(map)
 if(JSON.stringify(map).length<budget)return map
 const cap=Math.floor(budget/items.length)
 return Object.fromEntries(items.map(([name,text])=>{
  if(!text||text.length<=cap)return [name,text]
  const lower=text.toLowerCase()
  const hit=words.map(w=>lower.indexOf(w)).find(n=>n>=0)??0
  const offset=Math.max(0,hit-Math.floor(cap/3))
  return [name,{length:text.length,offset,excerpt:text.slice(offset,offset+cap)}]
 }))
}

export function inspectFiles(map,query){
 const {op,path:name,offset=0,term}=query
 if(op==='read'&&Object.hasOwn(map,name)&&typeof map[name]==='string'&&Number.isSafeInteger(offset)&&offset>=0&&offset<=map[name].length)
  return {path:name,offset,text:map[name].slice(offset,offset+8000)}
 if(op==='search'&&typeof term==='string'&&term.length>0&&term.length<=120){
  const matches=[]
  for(const [file,text] of Object.entries(map)){
   if(!text)continue
   for(let i=text.indexOf(term);i>=0;i=text.indexOf(term,i+term.length)){
    matches.push({path:file,offset:i,excerpt:text.slice(Math.max(i-100,0),i+180)})
    if(matches.length===16)return matches
   }
  }
  return matches
 }
 throw Error('승인한 파일 안에서만 읽거나 검색할 수 있습니다.')
}

// All matches refer to the original snapshot. Reject ambiguous or overlapping replacements.
export function materialize(data,j){
 if(!Array.isArray(data.files))throw Error('파일 목록이 필요합니다.')
 const view=contextFiles(j.before,j.goal||'')
 return data.files.map(f=>{
  if(!j.edit.includes(f.path))throw Error('수정 범위 밖의 파일입니다.')
  const source=j.before[f.path]
  if(!Object.hasOwn(f,'edits')){
   if(source&&view[f.path]!==source)throw Error('긴 파일은 부분 수정으로 제출하세요.')
   return f
  }
  if(typeof source!=='string'||f.content!==undefined||!Array.isArray(f.edits)||!f.edits.length||f.edits.length>80)throw Error('부분 수정 형식 오류')
  const parts=f.edits.map(({find,replace})=>{
   if(typeof find!=='string'||!find||typeof replace!=='string')throw Error('찾을 원문과 변경 내용을 확인하세요.')
   const start=source.indexOf(find)
   if(start<0||start!==source.lastIndexOf(find))throw Error('한 곳에서만 일치하도록 원문을 지정하세요.')
   return {start,end:start+find.length,replace}
  }).sort((a,b)=>a.start-b.start)
  let last=0,content=''
  for(const part of parts){
   if(part.start<last)throw Error('수정 범위가 겹칩니다.')
   content+=source.slice(last,part.start)+part.replace
   last=part.end
  }
  return {path:f.path,content:guard(content+source.slice(last))}
 })
}
