// Always start from the original folder. A failed launch falls back to the last working copy.
import {snapshotTo} from './snapshots.mjs'
import {verifyStage} from './stable.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {spawnSync} from 'node:child_process'
const home=path.join(os.homedir(),'.settalk','personal-v3')
const file=path.join(home,'current.json'),next=path.join(home,'next.json')
const read=f=>{try{return JSON.parse(fs.readFileSync(f))}catch{return null}}
const base=read(path.join(import.meta.dirname,'package.json')).version
function dir(r){
 if(!r||!/^v\d+\.\d+\.\d+$/.test(r.tag)||!/^pkg-[a-zA-Z0-9]+$/.test(r.folder))return
 const root=path.join(home,'updates',r.folder,'app')
 if(!fs.existsSync(path.join(import.meta.dirname,'official.pem'))||r.source!=='official')return
 try{if(!verifyStage(root,r.tag))return}catch{console.error('업데이트 무결성 확인 실패');return}
 if(read(path.join(root,'package.json'))?.version===r.tag.slice(1)&&fs.existsSync(path.join(root,'server.mjs')))return root
}
const newer=(a,b)=>a.localeCompare(b,'en',{numeric:true})>0
import {randomUUID} from "node:crypto"
function bootOnce(id){
const old=read(file),pending=read(next)
const active=dir(old)&&newer(old.tag,'v'+base)?old:null
function launch(r,trial=false,backup=''){
 const cwd=dir(r)||import.meta.dirname
 return spawnSync(process.execPath,['server.mjs'],{cwd,windowsHide:true,stdio:process.platform==='win32'&&!process.stdout.isTTY?'ignore':'inherit',env:{...process.env,SETTALK_HANDOFF:id,SETTALK_BACKUP:backup,SETTALK_BASE:import.meta.dirname,SETTALK_TRIAL:trial?r.folder:''}}).status??1
}
if(dir(pending)&&newer(pending.tag,active?.tag||'v'+base)){
 let backup
 try{
 backup=fs.mkdtempSync(path.join(home,'before-update-'))
 for(const [sub,file,sourceName] of [['','main.sqlite'],['development','development.sqlite'],['','orchestration.sqlite','orchestration.sqlite']]){
  const source=path.join(home,sub,sourceName||'office.sqlite')
  if(!fs.existsSync(source))continue
  const db=new DatabaseSync(source,{readOnly:true})
  try{snapshotTo(db,path.join(backup,file))}finally{db.close()}
 }
 }catch{
  console.error('백업에 실패하여 현재 버전을 유지합니다.')
  return launch(active)
 }
 const status=launch(pending,true,backup)
 if(status&&read(next)?.folder===pending.folder){
  fs.writeFileSync(path.join(home,'failed-stable.json'),JSON.stringify({digest:pending.digest}))
  fs.rmSync(next,{force:true})
  console.error('새 버전을 시작하지 못해 이전 버전을 엽니다.')
  return launch(active)
 }else return status
}else return launch(active)
}
// The original launcher stays alive while the old server releases its port.
for(;;){
 const id=randomUUID(),request=path.join(home,'restart-'+id+'.json')
 const code=bootOnce(id)
 const handoff=code===75?read(request):null
 fs.rmSync(request,{force:true})
 if(!handoff||!['development','main'].includes(handoff.office)||typeof handoff.digest!=='string'||!/^(?:[0-9a-f]{64})?$/.test(handoff.digest)){
  process.exitCode=code
  break
 }
 process.env.SETTALK_RELAUNCH=handoff.office
 process.env.SETTALK_RETURN=handoff.digest
}
