import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawn} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {publishers,read} from './sources.mjs'
import {reference} from './integrations.mjs'
import {guard} from './sensitive.mjs'

export function researchPlan(kind,input){
 if(!kind)return null
 const query=guard(String(input||'').trim())
 if(kind==='github'){
  if(!/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/(issues|pull)\/[1-9]\d*\/?$/.test(query))throw Error('공개 GitHub 이슈 또는 PR 주소를 넣어 주세요.')
 }else if(!['news','samsung','windows','apple'].includes(kind)||query.length>80)throw Error('조사처와 제목 필터(80자 이내)를 확인하세요.')
 return {kind,query}
}
function installed(){
 const choices=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean)
 for(const root of choices)for(const suffix of ['Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe']){
  const exe=path.join(root,suffix)
  if(fs.existsSync(exe))return exe
 }
 throw Error('Edge 또는 Chrome 설치를 확인하세요.')
}
// A new empty profile, no account cookies. Only Node can fetch the two exact URLs per source.
async function browse(plan,get,exe,extra){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-news-'))
 const child=spawn(exe,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--disable-extensions','--disable-sync','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,...extra,'about:blank'],{windowsHide:true,stdio:'ignore'})
 let failed=false,ws,seq=0,session,timer
 child.on('error',()=>{failed=true})
 const pending=new Map()
 function stop(){
  failed=true
  for(const [,p] of pending)p.reject(Error('브라우저 응답 중단'))
  pending.clear()
 }
 const call=(method,params={},target=session)=>new Promise((resolve,reject)=>{
  if(failed)return reject(Error('브라우저가 중단됐어요.'))
  const id=++seq
  pending.set(id,{resolve,reject})
  ws.send(JSON.stringify({id,method,params,sessionId:target}))
 })
 try{
  const file=path.join(dir,'DevToolsActivePort')
  for(let i=0;i<150&&!failed&&!fs.existsSync(file);i++)await sleep(60)
  if(!fs.existsSync(file))throw Error('브라우저 시작 실패')
  const [port,endpoint]=fs.readFileSync(file,'utf8').trim().split(/\r?\n/)
  if(!/^\d+$/.test(port)||!/^\/devtools\/browser\/[\w-]+$/.test(endpoint))throw Error('브라우저 연결 실패')
  ws=new WebSocket('ws://127.0.0.1:'+port+endpoint)
  await new Promise((resolve,reject)=>{
   timer=setTimeout(()=>{stop();reject(Error('브라우저 연결 지연'));ws.close()},65000)
   ws.onopen=resolve;ws.onerror=()=>{stop();reject(Error('브라우저 연결 실패'))};ws.onclose=stop
  })
  let expected,body
  ws.onmessage=e=>{
   const msg=JSON.parse(e.data)
   if(msg.method==='Fetch.requestPaused'){
    const {requestId,request,resourceType}=msg.params
    const allowed=resourceType==='Document'&&request.url===expected&&request.method==='GET'
    const reply=allowed?call('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html; charset=utf-8'},{name:'Content-Security-Policy',value:"default-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-same-origin"}],body}):call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})
    reply.catch(()=>{})
   }
   const p=pending.get(msg.id)
   if(p){pending.delete(msg.id);if(msg.error)p.reject(Error('화면 분석 실패'));else p.resolve(msg.result)}
  }
  const {targetId}=await call('Target.createTarget',{url:'about:blank'})
  session=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId
  await call('Fetch.enable',{patterns:[{urlPattern:'*'}]})
  const evaluate=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value
  async function visit(url){
   if(failed)throw Error('브라우저 시간 초과')
   const html=await read(url,get)
   expected=url;body=Buffer.from(html).toString('base64')
   const result=await call('Page.navigate',{url})
   if(result.errorText)throw Error('기사 이동 실패')
   for(let i=0;i<60;i++){
    await sleep(50)
    if(await evaluate('location.href==='+JSON.stringify(url)+' && document.readyState==="complete"'))return
   }
   throw Error('페이지 응답 지연')
  }
  const rows=[],missing=[]
  for(const [i,[name,base,rule]] of publishers.entries()){
   if(plan.kind!=='news'&&plan.kind!==['samsung','windows','apple'][i])continue
   try{
    await visit(base)
    const links=await evaluate('Array.from(document.links).slice(0,800).map(a=>[a.href.slice(0,900),(a.innerText||a.title||"").trim().slice(0,240)])')
    let chosen
    for(const [href,title] of links){
     if(!title||!title.toLowerCase().includes(plan.query.toLowerCase()))continue
     try{
      const u=new URL(href)
      if(u.origin===new URL(base).origin&&!u.username&&!u.password&&rule.test(u.pathname)&&u.pathname.length<=800){chosen={name,title,url:u.origin+u.pathname};break}
     }catch{}
    }
    if(!chosen)throw Error('검색 결과 없음')
    await visit(chosen.url)
    const text=await evaluate('Array.from(document.querySelectorAll("article p,main p")).map(p=>p.innerText.trim()).filter(s=>s.length>18).join(" ").slice(0,1300)')
    if(!text)throw Error('본문 없음')
    rows.push({...chosen,text})
   }catch{missing.push(name)}
  }
  if(!rows.length)throw Error('조사 결과 없음 · 네트워크, 기사 제목 필터와 본문을 확인하세요.')
  return {rows,missing}
 }finally{
  clearTimeout(timer)
  if(ws?.readyState===1){ws.send(JSON.stringify({id:++seq,method:'Browser.close'}));await sleep(250)}
  ws?.close()
  if(child.exitCode===null)child.kill()
  await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:150}).catch(()=>{})
 }
}
export async function research(plan,get=fetch,exe,extra=[]){
 const {kind,query}=researchPlan(plan.kind,plan.query)
 const result=kind==='github'?{rows:[{url:query,text:(await reference({source:'github',link:query},get)).text.slice(0,4800)}],missing:[]}:await browse({kind,query},get,exe||installed(),extra)
 return guard(JSON.stringify({at:new Date().toISOString(),...result}))
}
