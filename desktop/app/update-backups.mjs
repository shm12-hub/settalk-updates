import fs from 'node:fs'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {snapshotTo} from './snapshots.mjs'
export function extraDatabases(home){
 const root=path.join(home,'offices'),out=[]
 for(const [sub,label] of [['','main'],['development','development']]){
  const source=path.join(home,sub,'miniapps.sqlite')
  if(fs.existsSync(source)){
   if(!fs.lstatSync(source).isFile())throw Error('관리대장 저장소 확인 필요')
   out.push([source,label+'-miniapps.sqlite'])
  }
 }
 const sessions=path.join(home,'development','project-sessions.sqlite')
 if(fs.existsSync(sessions)){
  if(!fs.lstatSync(sessions).isFile())throw Error('프로젝트 저장소 확인 필요')
  out.push([sessions,'development-project-sessions.sqlite'])
 }
 if(!fs.existsSync(root))return out
 for(const f of fs.readdirSync(root,{withFileTypes:true})){
  if(!f.isDirectory()||!/[a-f0-9]{24}/.test(f.name)||f.name.length!==24)continue
  for(const file of ['office.sqlite','orchestration.sqlite','project-sessions.sqlite','miniapps.sqlite']){
   const source=path.join(root,f.name,file)
   if(fs.existsSync(source)){
    if(!fs.lstatSync(source).isFile())throw Error('추가 사무실 저장소 확인 필요')
    out.push([source,f.name+'-'+file])
   }
  }
 }
 return out
}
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
 if(!files.every(f=>f.isFile()&&(names.includes(f.name)||f.name==='development-project-sessions.sqlite'||/^(main|development)-miniapps\.sqlite$/.test(f.name)||/^[a-f0-9]{24}-(office|orchestration|project-sessions|miniapps)\.sqlite$/.test(f.name)||f.name===marker)))return null
 return files.filter(f=>f.name!==marker).map(f=>f.name).sort()
}
// Called before opening any application database. Previous launchers don't
// pass a directory, so only accept a fresh backup of exactly the expected DBs.
export function verifyBackup(home,provided){
 const expected=names.filter((_,i)=>fs.existsSync(path.join(home,['office.sqlite','development/office.sqlite','orchestration.sqlite'][i]))).sort()
 const extra=extraDatabases(home)
 if(!expected.length&&!extra.length)return
 const latest=entries(home).map(dir=>({dir,time:fs.statSync(dir).mtimeMs})).sort((a,b)=>b.time-a.time)[0]
 const dir=provided||latest?.dir
 if(!dir||path.dirname(dir)!==home||!folder.test(path.basename(dir))||!fs.lstatSync(dir).isDirectory()||
    (!provided&&Date.now()-latest.time>300000)||!info(dir)||fs.existsSync(path.join(dir,marker)))throw Error('업데이트 직전 백업 확인 실패')
 for(const [source,name] of extra){
  expected.push(name)
  const target=path.join(dir,name)
  if(!fs.existsSync(target)){
   const db=new DatabaseSync(source,{readOnly:true})
   try{snapshotTo(db,target)}finally{db.close()}
  }
 }
 if(info(dir)?.join()!==expected.sort().join())throw Error('업데이트 직전 백업 확인 실패')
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
