import fs from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
const marker='settalk-verified.json'
const names=['main.sqlite','development.sqlite','orchestration.sqlite']
const folder=/^before-update-[a-zA-Z0-9]{6}$/
function entries(home){
 return fs.readdirSync(home,{withFileTypes:true})
  .filter(f=>f.isDirectory()&&folder.test(f.name))
  .map(f=>path.join(home,f.name))
}
function info(dir){
 const files=fs.readdirSync(dir,{withFileTypes:true})
 if(!files.every(f=>f.isFile()&&(names.includes(f.name)||f.name===marker)))return null
 return files.filter(f=>f.name!==marker).map(f=>f.name).sort()
}
// Called before opening any application database. Previous launchers don't
// pass a directory, so only accept a fresh backup of exactly the expected DBs.
export function verifyBackup(home,provided){
 const expected=names.filter((_,i)=>fs.existsSync(path.join(home,['office.sqlite','development/office.sqlite','orchestration.sqlite'][i]))).sort()
 if(!expected.length)return
 const latest=entries(home).map(dir=>({dir,time:fs.statSync(dir).mtimeMs})).sort((a,b)=>b.time-a.time)[0]
 const dir=provided||latest?.dir
 if(!dir||path.dirname(dir)!==home||!folder.test(path.basename(dir))||!fs.lstatSync(dir).isDirectory()||
    (!provided&&Date.now()-latest.time>300000)||info(dir)?.join()!==expected.join())throw Error('업데이트 직전 백업 확인 실패')
 for(const name of expected){
  const db=new DatabaseSync(path.join(dir,name),{readOnly:true})
  try{
   if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('백업 검사 실패')
  }finally{db.close()}
 }
 return dir
}
// Only rotate complete sets marked by us after a successful trial. Preserve
// older unmarked backups, extra files and backups containing other databases.
export function retainVerified(home,dir){
 if(!dir)return
 const files=info(dir)
 if(!files?.length)return
 fs.writeFileSync(path.join(dir,marker),JSON.stringify({files,time:Date.now()}),{flag:'wx',flush:true})
 const sets=[]
 for(const other of entries(home)){
  if(other===dir||!fs.existsSync(path.join(other,marker)))continue
  const actual=info(other)
  if(!actual||actual.join()!==files.join())continue
  const rec=JSON.parse(fs.readFileSync(path.join(other,marker),'utf8'))
  if(Number.isSafeInteger(rec.time)&&rec.files?.join()===actual.join())sets.push({other,time:rec.time})
 }
 for(const {other} of sets.sort((a,b)=>b.time-a.time).slice(2)){
  if(info(other)?.join()!==files.join())continue
  for(const f of [marker,...files])fs.unlinkSync(path.join(other,f))
  fs.rmdirSync(other)
 }
}
