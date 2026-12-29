import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {watchFolder,folderPath,pollRepo,fingerprint} from './triggers.mjs'
import {bridgeVault} from './session-store.mjs'
import {bridge} from './bridges/index.mjs'
import {telegram} from './bridges/telegram.mjs'
import {sendWebhook,webhookURL} from './bridges/webhook.mjs'
import {skillFile} from './skills.mjs'
import {approvedMarkdown} from './deliverables.mjs'
import {approvedComment} from './review-pr.mjs'
export function assistantTools(home,desk,scope){
 const file=path.join(home,'assistant-tools.json'),vault=bridgeVault(path.join(home,'messenger.dpapi'))
 const write=()=>{fs.writeFileSync(file+'.tmp',JSON.stringify(state),{mode:0o600,flag:'wx',flush:true});fs.renameSync(file+'.tmp',file)}
 const state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{seen:[],queue:[],github:{}}
 let listener,watcher,timer,status='',revision=0
 const enqueue=item=>{
  if(state.seen.includes(item.key))return
  state.seen=[item.key,...state.seen].slice(0,1000)
  if(!item.initial)state.queue=[{...item,id:randomUUID()},...state.queue].slice(0,100)
  write()
 }
 function stop(){
  revision++
  listener?.stop();listener=null;watcher?.();watcher=null;clearInterval(timer)
 }
 function start(){
  stop()
  if(state.paused)return
  const epoch=revision
  const add=item=>{if(epoch===revision)enqueue(item)}
  try{
   if(state.kind)listener=bridge(vault.load(),desk,add)
   if(state.folder)watcher=watchFolder(state.folder,add)
   if(state.repo){
    const poll=async()=>{
     try{
      await pollRepo(state.repo,state.github,add)
      if(epoch===revision)write()
     }catch{status='저장소 확인 실패'}
    }
    timer=setInterval(poll,301000);timer.unref();void poll()
   }
  }catch{status='저장한 설정을 확인하세요.'}
 }
 start()
 const view=days=>({kind:state.kind,paused:!!state.paused,folder:state.folder,repo:state.repo,queue:state.queue,status:listener?.errors.message||status,usage:desk.metrics.list(scope,days),skills:desk.command({op:'view'}).skills.items.map(({id,name})=>({id,name}))})
 async function command(d){
  if(d.op==='view')return view(d.days)
  if(d.op==='dry')return {key:fingerprint('dry:'+String(d.name)),goal:'시험 업무 · 외부 실행 없음'}
  if(d.op==='report'||d.op==='comment'){
   const j=desk.command({op:'view'}).jobs.find(j=>j.id===d.id&&j.spaces.includes(scope))
   const text=approvedMarkdown(j)
   if(d.op==='report')return {text,digest:fingerprint(text)}
   if(d.confirm!=='publish-comment'||d.digest!==fingerprint(text))throw Error('보고서를 다시 확인하세요.')
   const key=fingerprint(d.url+'|'+text)
   if(state.seen.includes(key))throw Error('이미 전송을 요청했습니다.')
   enqueue({key,initial:true})
   await approvedComment(d.url,text);return {ok:true}
  }
  if(d.confirm!==true)throw Error('PC에서 직접 확인하세요.')
  if(d.op==='import'||d.op==='export'){
   const skills=desk.command({op:'view'}).skills
   const dir=path.join(home,'skills')
   if(d.op==='export'){
    const item=skills.items.find(x=>x.id===d.id)
    if(!item)throw Error('스킬을 선택하세요.')
    skillFile(dir,d.slug,item)
   }else desk.command({op:'skill-save',skillsRevision:skills.revision,...skillFile(dir,d.slug)})
  }else if(d.op==='connect'||d.op==='test'){
   if(process.platform!=='win32')throw Error('Windows DPAPI가 필요합니다.')
   const config={kind:d.kind,scope,since:Date.now()}
   if(d.kind==='telegram'){
    Object.assign(config,{token:d.token,chat:d.chat,commands:!!d.commands})
    const call=telegram(config)
    if(d.op==='test')await call('getMe',{})
   }else{
    config.url=webhookURL(d.kind,d.url)
    if(d.op==='test')await sendWebhook(config,'SetTalk 연결 시험')
   }
   if(d.op==='test')return {ok:true}
   vault.save(config);state.kind=d.kind
  }else if(d.op==='watch'){
   if(d.repo&&(!/^[a-z0-9_-]+\/[a-z0-9_.-]+$/i.test(d.repo)||d.repo.includes('..')))throw Error('owner/repo 형식입니다.')
   state.folder=d.folder?folderPath(d.folder):''
   if(state.repo!==d.repo)state.github={}
   state.repo=d.repo||''
  }else if(d.op==='pause')state.paused=!state.paused
  else if(d.op==='disconnect'){stop();vault.remove();delete state.kind}
  else if(d.op==='submit'||d.op==='dismiss'){
   const item=state.queue.find(x=>x.key===d.key)
   if(!item)throw Error('처리된 요청입니다.')
   if(d.op==='submit')desk.command({op:'submit',scope,cap:2,goal:item.goal,id:item.id||randomUUID(),review:false})
   state.queue=state.queue.filter(x=>x.key!==d.key)
  }else throw Error('지원하지 않는 동작입니다.')
  status='';write();start();return view()
 }
 return {command,stop}
}
