import {createHash} from 'node:crypto'

const hash=value=>createHash('sha256').update(value).digest('hex')
export function inventory(files){
 return Object.keys(files).sort().map(path=>[path,files[path]===null?null:hash(files[path])])
}
export function artifact(j){
 return hash(JSON.stringify([j.id,j.root,j.commit,j.goal,j.edit,inventory(j.before),inventory(j.after),j.report,j.manual,j.reviews,j.instructions,j.review,j.mandatory,j.writer,j.reviewedHash,j.summary]))
}
export function verifyArtifact(j,expected){
 if(j.approvedVersion!==expected||!expected||!j.after||artifact(j)!==expected||!j.checked||j.recheckFailed||(j.review||j.mandatory)&&(j.reviews.at(-1)?.pass!==true||j.reviewedHash!==j.candidateHash))
  throw Error('검토한 수정안 또는 검사 결과가 변경됐습니다. 다시 확인하세요.')
}
export function checkScope(j){
 const allowed=new Set(j.edit)
 if(j.sourceHash&&j.sourceHash!==hash(JSON.stringify(inventory(j.before))))throw Error('시작 시점의 파일 기록이 변경됐습니다.')
 if(!j.after)return
 if(Object.keys(j.after).length!==Object.keys(j.before).length||Object.keys(j.before).some(n=>
  !Object.hasOwn(j.after,n)||j.before[n]!==j.after[n]&&(!allowed.has(n)||typeof j.after[n]!=='string')))
  throw Error('허용 범위 밖의 변경 또는 파일 누락입니다.')
 if(j.candidateHash&&j.candidateHash!==hash(JSON.stringify(inventory(j.after))))throw Error('저장된 수정안의 내용이 변경됐습니다.')
}
export const fingerprint=files=>hash(JSON.stringify(inventory(files)))
export function reviewPacket(j){
 const changed=j.edit.filter(n=>j.before[n]!==j.after[n])
 return {goal:j.goal,scope:j.edit,criteria:j.instructions||[],verification:j.report,
  files:changed.map(path=>{
   const before=j.before[path]??'',after=j.after[path]
   let start=0,end=0
   while(start<before.length&&before[start]===after[start])start++
   while(end<Math.min(before.length,after.length)-start&&before.at(-1-end)===after.at(-1-end))end++
   const cap=Math.floor(12000/changed.length)
   const excerpt=text=>text.slice(start,Math.min(start+cap,text.length-end))
   return {path,contextBefore:after.slice(Math.max(0,start-100),start),contextAfter:after.slice(after.length-end,after.length-end+100),kind:j.before[path]===null?'new':'modified',offset:start,removed:excerpt(before),added:excerpt(after),
    truncated:Math.max(before.length,after.length)-end-start>cap,bytes:Buffer.byteLength(after)}
  })}
}
