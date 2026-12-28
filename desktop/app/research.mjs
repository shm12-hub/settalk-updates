import stopTree from './process-tree.cjs'
import {webURL,publicRead,explore} from './public-web.mjs'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawn} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {publishers,read} from './sources.mjs'
import {reference} from './integrations.mjs'
import {guard} from './sensitive.mjs'

const docHosts=new Set(['developer.mozilla.org','docs.python.org','docs.github.com','learn.microsoft.com','developer.chrome.com','nodejs.org','docs.oracle.com','docs.spring.io','react.dev','ko.react.dev'])
function publicDoc(raw,base){
 try{
  const u=new URL(raw,base)
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.search||!docHosts.has(u.hostname)||base&&u.origin!==new URL(base).origin)return
  if(u.pathname.length>450||/%(?:2f|5c|00)|\.(?:pdf|zip|exe|msi|png|jpg|svg|js|css)$/i.test(u.pathname))return
  return u.origin+u.pathname
 }catch{}
}
// Search the rendered public document locally. The query is never sent to a search engine.
async function followDocs(plan,visit,evaluate){
 const queue=new Map([[plan.start,1]]),seen=new Set(),rows=[]
 const terms=[...new Set(plan.query.toLowerCase().split(/[,\s]+/).filter(Boolean))]
 const rank=text=>terms.reduce((s,t)=>s+Number(text.toLowerCase().includes(t)),0)
 while(queue.size&&seen.size<(plan.deep?8:4)&&rows.length<plan.pages){
  const [url]=[...queue].sort((a,b)=>b[1]-a[1])[0]
  queue.delete(url);seen.add(url)
  try{
   await visit(url)
   const page=await evaluate(`(()=>{
    const root=document.querySelector('main,article,[role=main],.document')||document.body
    return {title:(root.querySelector('h1')?.innerText||document.title).trim().slice(0,160),
     blocks:Array.from(root.querySelectorAll('p,li,pre,td,h2,h3')).slice(0,600).map(n=>n.innerText.trim().slice(0,650)).filter(Boolean),
     links:Array.from(document.links).slice(0,500).map(n=>[n.href.slice(0,700),n.innerText.slice(0,160)])}
   })()`)
   const blocks=[...new Set(page.blocks)].sort((a,b)=>rank(b)-rank(a))
   const score=rank(page.title)*2+rank(blocks[0]||'')
   if(blocks.length&&score)rows.push({url,title:page.title,text:blocks.join(' ').slice(0,1300),score})
   for(const [href,title] of page.links){
    const link=publicDoc(href,plan.start)
    if(!link||seen.has(link)||queue.size>=1000)continue
    const priority=rank(title)*2+rank(link)
    if(priority>(queue.get(link)||0))queue.set(link,priority)
   }
  }catch{}
 }
 if(!rows.length)throw Error('공식 문서에 일치하는 본문이 없어요. 시작 주소와 검색어를 확인하세요.')
 return {rows:rows.sort((a,b)=>b.score-a.score),visits:seen.size,missing:[]}
}
export function researchPlan(kind,input,options={}){
 if(!kind)return null
 const query=guard(String(input||'').trim())
 if(kind==='web'){
  if(!query||query.length>80||!query.split(/[,\s]+/).some(Boolean))throw Error('공개 검색어를 80자 이내로 입력하세요.')
  if(options.start)webURL(options.start)
 }else if(kind==='docs'){
  if(!publicDoc(options.start)||!query||query.length>80||!query.split(/[,\s]+/).some(Boolean))throw Error('지원하는 공식 문서 주소와 검색어를 입력하세요.')
 }else if(kind==='github'){
  if(!/^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/(?:(?:issues|pull)\/[1-9]\d*|pull\/[1-9]\d*\/checks|actions|releases)\/?$/.test(query))throw Error('공개 GitHub 이슈, PR, Actions 또는 Releases 주소를 넣어 주세요.')
 }else if(!['news','samsung','windows','apple'].includes(kind)||query.length>80)throw Error('조사처와 제목 필터(80자 이내)를 확인하세요.')
 const pages=options.pages??1
 if(![1,2,3].includes(pages))throw Error('기사 수를 확인하세요.')
 return {kind,query,...(kind==='web'&&options.start?{start:webURL(options.start)}:{}),...(kind==='docs'?{start:publicDoc(options.start)}:{}),...(options.deep===true&&kind!=='github'?{deep:true}:{}),...(options.changes===true?{changes:true}:{}),...(options.retry===true?{retry:true}:{}),...(kind!=='github'&&pages>1?{pages}:{})}
}
export function installed(){
 const choices=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA].filter(Boolean)
 for(const root of choices)for(const suffix of ['Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe']){
  const exe=path.join(root,suffix)
  if(fs.existsSync(exe))return exe
 }
 throw Error('Edge 또는 Chrome 설치를 확인하세요.')
}
// A new empty profile, no account cookies. Only Node can fetch the two exact URLs per source.
export function renderSnapshot(html,width,exe=installed(),extra=[]){
 return browse({},null,exe,extra,{html,width})
}
async function browse(plan,get,exe,extra,snapshot){
 for(let attempt=0;;attempt++){
  try{return await browserSession(plan,get,exe,extra,snapshot)}
  catch(e){
   if(attempt||!e.beforeConnect)throw e
   await sleep(400)
  }
 }
}
async function browserSession(plan,get,exe,extra,snapshot){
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
  let port,endpoint,ready=false
  for(let i=0;i<300&&!failed&&child.exitCode===null&&!child.signalCode;i++){
   if(fs.existsSync(file)){
    ;[port,endpoint]=fs.readFileSync(file,'utf8').trim().split(/\r?\n/)
    if(/^\d+$/.test(port)&&/^\/devtools\/browser\/[\w-]+$/.test(endpoint)){ready=true;break}
   }
   await sleep(60)
  }
  if(!ready)throw Object.assign(Error('브라우저 시작 실패'),{beforeConnect:true})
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
    const reply=allowed?call('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'text/html; charset=utf-8'},{name:'Content-Security-Policy',value:snapshot?"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; sandbox allow-same-origin":"default-src 'none'; base-uri 'none'; form-action 'none'; sandbox allow-same-origin"}],body}):call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})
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
   visited.push(url)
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
  if(snapshot){
   await call('Emulation.setDeviceMetricsOverride',{width:snapshot.width,height:840,deviceScaleFactor:1,mobile:false})
   expected='https://preview.invalid/'
   body=Buffer.from(snapshot.html).toString('base64')
   await call('Page.navigate',{url:expected})
   for(let n=0;n<60;n++){
    await sleep(50)
    if(await evaluate('location.href==="https://preview.invalid/" && document.readyState==="complete"')){
     const overflow=await evaluate('Math.max(0,document.documentElement.scrollWidth-innerWidth)')
     return {overflow,png:(await call('Page.captureScreenshot',{format:'png'})).data}
    }
   }
   throw Error('프리뷰 시간 초과')
  }
  const rows=[],missing=[],visited=[]
  if(plan.kind==='web')return await explore(plan,visit,evaluate)
  if(plan.kind==='docs')return await followDocs(plan,visit,evaluate)
  for(const [i,[name,base,rule]] of publishers.entries()){
   if(plan.kind!=='news'&&plan.kind!==['samsung','windows','apple'][i])continue
   try{
    await visit(base)
    const links=await evaluate('Array.from(document.links).slice(0,800).map(a=>[a.href.slice(0,900),(a.innerText||a.title||"").trim().slice(0,240)])')
    if(plan.deep){
     const seen=new Set([base])
     for(let page=2;page<=3;page++){
      const href=await evaluate('Array.from(document.links).find(a=>a.rel==="next"||/^(다음|next|older posts|다음 페이지|›|→)$/i.test(a.innerText.trim()))?.href')
      if(!href)break
      const u=new URL(href),root=new URL(base)
      if(u.origin!==root.origin||u.username||u.password||u.hash||seen.has(u.href))break
      const numbered=u.pathname===root.pathname+'page/'+page+'/'&&!u.search
      const parameter=u.pathname===root.pathname&&['?page='+page,'?paged='+page].includes(u.search)
      if(!numbered&&!parameter)break
      seen.add(u.href)
      try{
       await visit(u.href)
       links.push(...await evaluate('Array.from(document.links).slice(0,800).map(a=>[a.href.slice(0,900),(a.innerText||a.title||"").trim().slice(0,240)])'))
      }catch{break}
     }
    }
    const terms=[...new Set(plan.query.toLowerCase().split(',').map(s=>s.trim()).filter(Boolean))]
    const candidates=new Map()
    for(const [href,title] of links){
     if(!title)continue
     const score=terms.filter(q=>title.toLowerCase().includes(q)).length
     if(terms.length&&!score)continue
     try{
      const u=new URL(href)
      if(!/\/page\/\d+\/?$/.test(u.pathname)&&u.origin===new URL(base).origin&&!u.username&&!u.password&&rule.test(u.pathname)&&u.pathname.length<=800){
       const url=u.origin+u.pathname
       if(!candidates.has(url)||score>candidates.get(url).score)candidates.set(url,{name,title,url,score})
      }
     }catch{}
    }
    let hits=0,attempts=0
    for(const chosen of [...candidates.values()].sort((a,b)=>b.score-a.score)){
     if(hits>=plan.pages||++attempts>plan.pages+2)break
     try{
    await visit(chosen.url)
    const text=await evaluate('["article p","main p","[itemprop=articleBody] p",".entry-content p"].map(sel=>Array.from(document.querySelectorAll(sel)).map(p=>p.innerText.trim()).filter(s=>s.length>18).join(" ").slice(0,1300)).find(Boolean)')
    if(!text)continue
    rows.push({...chosen,text});hits++
     }catch{if(failed)throw Error('브라우저 중단')}
    }
    if(!hits)missing.push(name)
   }catch{missing.push(name)}
  }
  if(!rows.length)throw Error('조사 결과 없음 · 네트워크, 기사 제목 필터와 본문을 확인하세요.')
  return {rows,missing,visits:visited.length}
 }finally{
  clearTimeout(timer)
  if(ws?.readyState===1){ws.send(JSON.stringify({id:++seq,method:'Browser.close'}));await sleep(250)}
  ws?.close()
  if(child.exitCode===null)stopTree(child)
  await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:150}).catch(()=>{})
 }
}
export async function research(plan,get=fetch,exe,extra=[]){
 const {kind,query,pages=1,deep,start}=researchPlan(plan.kind,plan.query,plan)
 const result=kind==='github'?{rows:[{url:query,text:(await reference({source:'github',link:query},get)).text.slice(0,4800)}],missing:[]}:await browse({kind,query,pages,deep,start},kind==='web'&&get===fetch?publicRead:get,exe||installed(),extra)
 // Keep complete URLs and reserve room for the user's saved notes.
 const payload={at:new Date().toISOString(),...result}
 while(JSON.stringify(payload).length>7950&&payload.rows.length>1){
  const row=payload.rows.reduce((a,b)=>a.text.length>b.text.length?a:b)
  if(row.text.length>300)row.text=row.text.slice(0,row.text.length-160)
  else{payload.rows.pop();payload.truncated=true}
 }
 return guard(JSON.stringify(payload))
}
