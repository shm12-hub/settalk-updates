import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {verifyStage} from './stable.mjs'

export function stageRestart(home,tag,development,digest){
 const base=process.env.SETTALK_BASE
 if(!base||!path.isAbsolute(base)||!fs.existsSync(path.join(base,'boot.mjs')))throw Error('셋톡 자동 업데이트 바로가기로 실행해 주세요.')
 if(!fs.existsSync(path.join(home,'next.json'))||fs.existsSync(path.join(home,'auto-off')))throw Error('다운로드된 업데이트를 확인하세요.')
 const next=JSON.parse(fs.readFileSync(path.join(home,'next.json')))
 if(next.source!=='official'||next.tag!==tag||!/^pkg-[a-zA-Z0-9]+$/.test(next.folder)||!verifyStage(path.join(home,'updates',next.folder,'app'),tag))throw Error('업데이트 파일을 다시 확인하세요.')
 // Wait for the supervisor to load before committing to shutdown.
 return new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[import.meta.filename],{cwd:base,detached:process.platform!=='win32',windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],env:{...process.env,SETTALK_RETURN:digest,SETTALK_RELAUNCH:development?'development':'main',SETTALK_TRIAL:'',SETTALK_BACKUP:''}})
  let done=false
  const fail=()=>{
   if(done)return
   done=true;clearTimeout(timer)
   try{child.kill()}catch{}
   reject(Error('재시작 준비에 실패해 현재 창을 유지합니다. 다시 시도해 주세요.'))
  }
  const timer=setTimeout(fail,8000)
  child.once('error',fail);child.once('exit',fail)
  child.once('message',m=>{
   if(m!=='ready'||done)return fail()
   done=true;clearTimeout(timer)
   child.unref();child.channel?.unref()
   resolve()
  })
 })
}
if(process.send&&process.env.SETTALK_RELAUNCH){
 const cwd=process.env.SETTALK_BASE
 if(!fs.existsSync(path.join(cwd,'boot.mjs')))process.exit(1)
 // The IPC pipe closes when the server exits, even if the Windows PID is reused.
 const timer=setTimeout(()=>process.exit(1),30000)
 process.once('disconnect',async()=>{
  clearTimeout(timer)
  await sleep(850)
  const launch=()=>new Promise(resolve=>{
   // Use the running Node executable directly. A GUI stub can exit before boot starts.
   const app=spawn(process.execPath,[path.join(cwd,'boot.mjs')],{cwd,stdio:'ignore',windowsHide:true,detached:process.platform!=='win32'})
   const timer=setTimeout(()=>{app.unref();resolve(true)},3000)
   const failed=()=>{clearTimeout(timer);resolve(false)}
   app.once('error',failed)
   app.once('exit',code=>{clearTimeout(timer);resolve(code===0)})
  })
  if(!await launch()){await sleep(1200);await launch()}
 })
 process.send('ready')
}
