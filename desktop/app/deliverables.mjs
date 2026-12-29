import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {guard} from './sensitive.mjs'
const hash=s=>createHash('sha256').update(s).digest('hex')
export function output(home,j){
 if(!j.individual||!['실행 완료','확정','Instagram 게시 완료'].includes(j.closed)||!j.tasks.every(t=>t.phase===5))throw Error('완료된 개별 업무만 저장할 수 있어요.')
 const dir=path.join(home,'results',String(j.scope),hash(String(j.owner)).slice(0,20))
 const name='SetTalk-'+new Date(j.at).toISOString().replace(/[:.]/g,'-')+'-'+hash(j.id).slice(0,12)+'.txt'
 const lines=[j.goal,j.ownerName,new Date(j.at).toISOString(),j.closed]
 if(j.evidence)lines.push('수집 시각 '+j.evidence.at,...j.evidence.urls)
 for(const [i,t] of j.tasks.entries())lines.push((i+1)+'. '+t.goal,t.result,t.review&&'검토 의견 · '+t.review)
 const text=guard(lines.filter(Boolean).join('\n\n'))
 return {dir,name,text,digest:hash(text)}
}
export function archive(home,j){
 const {dir,name,text,digest}=output(home,j)
 for(const folder of [path.dirname(path.dirname(dir)),path.dirname(dir),dir]){
  if(!fs.existsSync(folder))fs.mkdirSync(folder,{mode:0o700})
  if(!fs.lstatSync(folder).isDirectory())throw Error('저장 경로 확인 필요')
 }
 const file=path.join(dir,name)
 if(!fs.existsSync(file)){
  const tmp=file+'.'+randomUUID()
  try{
   fs.writeFileSync(tmp,text,{mode:0o600,flag:'wx',flush:true})
   fs.linkSync(tmp,file)
  }finally{fs.rmSync(tmp,{force:true})}
 }
 const stat=fs.lstatSync(file)
 if(!stat.isFile()||stat.size!==Buffer.byteLength(text)||hash(fs.readFileSync(file))!==digest)throw Error('파일 불일치')
 return file
}

export function approvedMarkdown(j){
 if(j?.status!=='확정'||!j.tasks?.every(t=>t.phase===5))throw Error('확정한 결과만 내보낼 수 있습니다.')
 return guard(['# '+j.goal,...j.tasks.map((t,i)=>'## '+(i+1)+'. '+t.goal+'\n\n'+t.result)].join('\n\n'))
}
