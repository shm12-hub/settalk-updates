import {backupLimit} from './worker/limits.js'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
export function candidate(dir,expected){
 let files=[]
 try{files=fs.readdirSync(dir,{withFileTypes:true})}catch{return null}
 const list=[]
 for(const file of files){
  if(!file.isFile()||!/^SetTalk-(?:[a-f0-9]{10}|\d{4}-\d\d-\d\d)(?: \(\d+\))?\.json$/i.test(file.name))continue
  try{
   const full=path.join(dir,file.name),s=fs.lstatSync(full)
   if(s.isFile()&&s.size<=backupLimit)list.push({full,time:s.mtimeMs})
  }catch{}
 }
 for(const {full,time} of list.sort((a,b)=>b.time-a.time).slice(0,10)){
  try{
   const raw=fs.readFileSync(full),id=createHash('sha256').update(raw).digest('hex')
   if(expected&&id!==expected)continue
   const v=JSON.parse(raw),d=v.data
   if(v.format!=='settalk-personal-v1'||!Array.isArray(d?.team)||!Array.isArray(d.log)||typeof d.title!=='string')continue
   if(expected)return v
   return {id,time,name:path.basename(full),title:d.title.slice(0,40),people:d.team.length,count:d.log.length}
  }catch{}
 }
 return null
}
