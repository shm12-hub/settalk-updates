import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import {installed} from './research.mjs'
import {webURL,publicIP} from './public-web.mjs'
import {guard} from './sensitive.mjs'

const check=(v,msg='직원 브라우저를 다시 확인하세요.')=>{if(!v)throw Error(msg)}
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
// Only fixed operations on visible controls in an isolated world. No page-provided code.
function controls(action,expected){
 const visible=e=>e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&e.getBoundingClientRect().width>0&&!e.disabled&&!e.readOnly
 const label=e=>(e.innerText||e.getAttribute('aria-label')||e.placeholder||e.title||'').trim().slice(0,90)
 const list=[]
 for(const e of Array.from(document.querySelectorAll('a[href],button,input,textarea,[contenteditable=true]')).slice(0,900)){
  if(!visible(e))continue
  const name=label(e)
  if(e.matches('a[href]')&&name&&e.origin===location.origin&&!e.download&&!/logout|delete|unsubscribe|checkout|remove|구매|결제|탈퇴|로그아웃|삭제/i.test(e.href+name))list.push([e,'link',name,e.href])
  if(e.tagName==='BUTTON'&&/^(더 보기|더보기|다음|이전|다음 페이지|이전 페이지|next|previous|load more|show more)$/i.test(name)&&!e.form)list.push([e,'button',name])
  if(e.matches('input[type=search],input[type=text],input:not([type])')&&e.form&&e.form.method==='get'&&new URL(e.form.action).origin===location.origin&&/search|검색|^q$|query/i.test(e.name+' '+name+' '+e.type)&&!e.form.querySelector('input[type=password]'))list.push([e,'search',name||'검색',e.form.action])
  if(e.matches('textarea,[contenteditable=true]')&&!e.closest('[aria-hidden=true]')&&!e.closest('form:has(input[type=password])')&&!/password|비밀번호|인증|token|secret/i.test(name+e.id+e.name))list.push([e,'draft',e.placeholder||e.getAttribute('aria-label')||'본문'])
 }
 const options=list.map(([,kind,title,href],index)=>({kind,title,index,href})).filter(x=>x.kind!=='link'||x.index<100).slice(0,140)
 if(action?.verify){
  const target=list[action.index]
  return {matches:!!target&&target[1]==='draft'&&location.href===expected.url&&(target[0].value??target[0].textContent)===action.text}
 }
 if(!action)return {url:location.href,title:document.title.slice(0,120),options}
 const item=list[action.index]
 if(!item||location.href!==expected.url)return false
 const [e,kind,title,href]=item
 if(kind!==expected.kind||title!==expected.title||href!==expected.href)return false
 if(kind==='button')e.click()
 else if(kind==='search'){
  e.value=action.text
  e.form.requestSubmit()
 }else if(kind==='draft'){
  if((e.value||e.innerText||'').trim())return false
  e.focus()
  if(e.tagName==='TEXTAREA')Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,action.text)
  else e.textContent=action.text
  e.dispatchEvent(new Event('input',{bubbles:true}))
 }else return false
 return true
}

import {Resolver} from 'node:dns/promises'
import {createServer} from 'node:http'
import {connect,isIP,BlockList} from 'node:net'
import stopTree from './process-tree.cjs'

const global6=new BlockList(),reserved6=new BlockList()
global6.addSubnet('2000::',3,'ipv6')
for(const [prefix,n] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]])reserved6.addSubnet(prefix,n,'ipv6')
const public6=ip=>isIP(ip)===6&&global6.check(ip,'ipv6')&&!reserved6.check(ip,'ipv6')
async function addresses(host){
 const resolver=new Resolver({timeout:2000,tries:2})
 const query=async type=>{
  try{return await resolver[type](host)}
  catch(e){if(e.code==='ENODATA')return [];throw e}
 }
 return (await Promise.all([query('resolve4'),query('resolve6')])).flat()
}
function networkURL(raw){
 const u=new URL(raw)
 u.search='';u.hash=''
 return webURL(u.href)
}
export async function publicTarget(raw,lookup=addresses){
 const {hostname}=new URL(webURL(raw))
 const ips=await lookup(hostname)
 check(ips.length&&ips.every(ip=>publicIP(ip)||public6(ip)),'공개된 인터넷 주소만 열 수 있어요.')
 return ips[0]
}
// Revalidate every CONNECT, then dial a numeric address without another DNS lookup.
// TLS, SNI and certificate checks stay with Chromium.
async function browserProxy(lookup){
 const sockets=new Set()
 const track=s=>{sockets.add(s);s.once('close',()=>sockets.delete(s));s.on('error',()=>s.destroy());return s}
 const server=createServer((req,res)=>res.writeHead(403).end())
 server.on('connection',track)
 server.on('connect',async(req,client,head)=>{
  try{
   check(/^[a-z0-9.-]+:443$/i.test(req.url))
   const ip=await publicTarget('https://'+req.url+'/',lookup)
   if(client.destroyed||!server.listening)return
   const upstream=track(connect({host:ip,port:443}))
   upstream.setTimeout(15000,()=>upstream.destroy())
   client.once('close',()=>upstream.destroy())
   upstream.once('close',()=>client.destroy())
   upstream.once('connect',()=>{
    upstream.setTimeout(0)
    client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
    if(head.length)upstream.write(head)
    upstream.pipe(client);client.pipe(upstream)
   })
  }catch{client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')}
 })
 await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
 return {port:server.address().port,close(){server.close();for(const s of sockets)s.destroy()}}
}

async function launch(dir,options,exit){
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const file=path.join(dir,'DevToolsActivePort')
 const before=fs.existsSync(file)?fs.statSync(file).mtimeMs:0
 const exe=options.exe||installed()
 const proxy=await browserProxy(options.lookup)
 let child
 try{child=spawn(exe,['--no-first-run','--no-default-browser-check','--disable-sync','--disable-extensions','--disable-background-networking','--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--user-data-dir='+dir,...(options.args||[]),'--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp','--proxy-server=http://127.0.0.1:'+proxy.port,'--proxy-bypass-list=<-loopback>','about:blank'],{stdio:'ignore'})}catch(e){proxy.close();throw e}
 let ws,id=0,session,dead=false,closing=false
 const pending=new Map()
 function finish(){
  if(dead)return
  dead=true;proxy.close()
  for(const p of pending.values())p.reject(Error('직원 창 연결이 종료됐어요.'))
  pending.clear();exit()
 }
 child.once('error',finish);child.once('exit',finish)
 const call=(method,params={},sessionId=session)=>new Promise((resolve,reject)=>{
  check(!dead&&ws.readyState===1)
  const n=++id,timer=setTimeout(()=>{pending.delete(n);reject(Error('브라우저 응답 지연 · 창을 확인하세요.'))},12000)
  pending.set(n,{resolve:v=>{clearTimeout(timer);resolve(v)},reject:e=>{clearTimeout(timer);reject(e)}})
  ws.send(JSON.stringify({id:n,method,params,sessionId:sessionId||undefined}))
 })
 const close=async()=>{
  closing=true
  if(ws?.readyState===1)await call('Browser.close',{},null).catch(()=>{})
  for(let n=0;n<30&&!dead;n++)await sleep(100)
  if(!dead){
   stopTree(child)
   for(let n=0;n<20&&!dead;n++)await sleep(50)
  }
  ws?.close();finish()
 }
 try{
  let address
  for(let i=0;i<160&&!dead;i++){
   await sleep(65)
   if(!fs.existsSync(file)||fs.statSync(file).mtimeMs===before)continue
   const [port,endpoint]=fs.readFileSync(file,'utf8').trim().split(/\r?\n/)
   if(/^\d+$/.test(port)&&/^\/devtools\/browser\/[\w-]+$/.test(endpoint)){address='ws://127.0.0.1:'+port+endpoint;break}
  }
  check(address&&!dead,'직원 창을 열 수 없어요. 기존 창이 열려 있다면 닫고 다시 시도하세요.')
  ws=new WebSocket(address)
  await new Promise((resolve,reject)=>{
   const t=setTimeout(()=>reject(Error('직원 창 연결 지연')),6000)
   ws.onopen=()=>{clearTimeout(t);resolve()}
   ws.onerror=()=>{clearTimeout(t);reject(Error('브라우저 연결 실패'))}
  })
  ws.onclose=()=>{
   // The socket can close before Chrome has flushed the profile.
   if(!closing&&!dead)stopTree(child)
  }
  ws.onmessage=e=>{
   const msg=JSON.parse(e.data),p=pending.get(msg.id)
   if(msg.method==='Fetch.requestPaused'){
    const {requestId,request}=msg.params
    const reply=async()=>{
     try{
      const {resourceType,redirectedRequestId}=msg.params
      const url=resourceType==='Document'&&!redirectedRequestId?request.url:networkURL(request.url)
      await publicTarget(url,options.lookup)
      if(options.fixture)return await options.fixture(call,msg.params)
      await call('Fetch.continueRequest',{requestId})
     }catch(e){if(e.expired)return;await call('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})}
    }
    reply().catch(e=>{if(!e.expired)close().catch(()=>{})})
    return
   }
   if(!p)return
   pending.delete(msg.id)
   if(msg.error)p.reject(Object.assign(Error('탭이 바뀌었어요. 다시 확인하세요.'),{expired:/Invalid InterceptionId|No resource with given identifier|Invalid requestId/i.test(msg.error.message)}))
   else p.resolve(msg.result)
  }
  const target=(await call('Target.getTargets')).targetInfos.find(t=>t.type==='page'&&t.url==='about:blank')
  check(target)
  session=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId
  await call('Page.enable')
  await call('Network.setBypassServiceWorker',{bypass:true})
  await call('Fetch.enable',{patterns:[{urlPattern:'*',requestStage:'Request'}]})
  async function navigate(url){
   await publicTarget(url,options.lookup)
   const result=await call('Page.navigate',{url})
   check(!result.errorText,'페이지를 열지 못했어요. 직원 창과 연결 상태를 확인하세요.')
  }
  async function inspect(action,expected){
   const {frameTree:{frame}}=await call('Page.getFrameTree')
   networkURL(frame.url)
   const {executionContextId}=await call('Page.createIsolatedWorld',{frameId:frame.id,worldName:'SetTalkControls'})
   const {result,exceptionDetails}=await call('Runtime.evaluate',{contextId:executionContextId,expression:'('+controls.toString()+')('+JSON.stringify(action||null)+','+JSON.stringify(expected||null)+')',returnByValue:true})
   check(!exceptionDetails&&result.value,'화면이 바뀌었거나 이미 내용이 있어요. 새로 읽어 주세요.')
   return result.value
  }
  return {close,navigate,inspect,focus:()=>call('Page.bringToFront')}
 }catch(e){await close();throw e}
}

export function staffBrowsers(options={}){
 const sessions=new Map()
 async function command(env,d){
  if(d.op==='orphans'||d.op==='cleanOrphans'){
   const office=env.readOffice()
   check(env.officeKey&&Array.isArray(office?.team),'사무실을 먼저 확인하세요.')
   const root=path.join(env.dir,'staff-browsers')
   const live=new Set(office.team.map(a=>digest([env.officeKey,a.id])))
   const stale=fs.existsSync(root)?fs.readdirSync(root,{withFileTypes:true}).filter(e=>{
    if(!e.isDirectory()||!/^[0-9a-f]{64}$/.test(e.name)||live.has(e.name))return false
    const marker=path.join(root,e.name,'.settalk-office')
    return fs.existsSync(marker)&&fs.readFileSync(marker,'utf8')===digest(env.officeKey)
   }).map(e=>e.name).sort():[]
   const token=digest(stale)
   if(d.op==='orphans')return {count:stale.length,token}
   check(d.confirm===true&&d.token===token,'정리할 직원 목록을 다시 확인하세요.')
   for(const key of stale){
    const s=sessions.get(key)
    check(!s?.busy,'직원 창에서 진행 중인 작업이 있습니다.')
    if(s)await s.browser.close()
    check(!sessions.has(key))
    fs.rmSync(path.join(root,key),{recursive:true,force:true,maxRetries:6,retryDelay:120})
   }
   return {count:0}
  }
  check(typeof d.owner==='string'&&env.officeKey)
  const key=digest([env.officeKey,d.owner])
  const dir=path.join(env.dir,'staff-browsers',key)
  const user=env.readOffice()?.team.find(a=>a.kind==='guest'&&a.id===d.owner)
  const old=sessions.get(key)
  if(d.op==='stop'&&old){
   old.stopped=true
   await old.browser?.close()
   return {open:false}
  }
  check(user,'이 사무실의 직원을 선택하세요.')
  if(d.op==='record'){
   const entry=old?.log.at(-1)
   check(d.confirm===true&&old?.rev&&d.rev===old.rev&&!old.busy&&entry?.id===d.event,'마지막 조작을 다시 확인하세요.')
   return {...entry,owner:user.id}
  }
  if(d.op==='status')return {open:!!old,busy:!!old?.busy}
  if(d.op==='clear'){
   check(!old&&d.confirm===true,'직원 창을 닫고 초기화를 확인하세요.')
   fs.rmSync(dir,{recursive:true,force:true,maxRetries:6,retryDelay:120})
   return {open:false}
  }
  check(!old?.busy,'이 직원이 브라우저에서 작업 중입니다.')
  const s=old||{log:[]}
  if(!old){
   check(d.op==='open'&&sessions.size<4,'직원 창을 먼저 열어 주세요. 동시에 4개까지 열 수 있어요.')
   webURL(d.url)
   fs.mkdirSync(dir,{recursive:true,mode:0o700})
   const marker=path.join(dir,'.settalk-office')
   if(!fs.existsSync(marker))fs.writeFileSync(marker,digest(env.officeKey),{flag:'wx',mode:0o600})
   sessions.set(key,s)
  }
  s.busy=true
  try{
   if(!old)s.browser=await launch(dir,options,()=>{if(sessions.get(key)===s)sessions.delete(key)})
   if(s.stopped){await s.browser.close();throw Error('작업이 중지됐어요.')}
   const b=s.browser
   let action
   if(d.op==='open'){s.rev=null;await b.navigate(webURL(d.url))}
   else if(d.op==='focus')await b.focus()
   else if(d.op==='act'){
    check(d.confirm===true&&s.rev&&s.rev===d.rev&&Number.isInteger(d.index),'이미 처리했거나 바뀐 화면이에요.')
    const item=s.snapshot.options.find(v=>v.index===d.index)
    check(item)
    s.rev=null
    const now=await b.inspect()
    check(now.url===s.snapshot.url&&JSON.stringify(now.options.find(v=>v.index===d.index))===JSON.stringify(item),'페이지가 바뀌었어요. 다시 읽어 주세요.')
    if(item.kind==='link')await b.navigate(webURL(item.href))
    else{
     const text=guard(String(d.text||'').trim())
     if(item.kind==='search')webURL(item.href)
     if(item.kind==='search'||item.kind==='draft')check(text&&text.length<=(item.kind==='search'?100:4000),'입력 길이를 확인하세요.')
     await b.inspect({index:d.index,text},{...item,url:now.url})
    }
    action=item
   }else check(d.op==='read')
   await sleep(d.op==='read'?0:450)
   let snapshot=await b.inspect()
   if(action){
    let observed=false
    for(let i=0;i<5&&!s.stopped;i++){
     if(i){await sleep(350);snapshot=await b.inspect()}
     const current=new URL(webURL(snapshot.url))
     if(current.origin!==new URL(s.snapshot.url).origin)break
     observed=action.kind==='draft'?(await b.inspect({verify:true,index:d.index,text:d.text.trim()},{url:s.snapshot.url})).matches:
      action.kind==='link'?snapshot.url===action.href&&snapshot.url!==s.snapshot.url:
      action.kind==='search'?snapshot.url!==s.snapshot.url&&[...current.searchParams.values()].includes(d.text.trim()):
      snapshot.url!==s.snapshot.url||snapshot.title!==s.snapshot.title||digest(snapshot.options)!==digest(s.snapshot.options)
     if(observed)break
    }
    s.log.push({id:randomUUID(),origin:new URL(s.snapshot.url).origin,kind:action.kind,at:Date.now(),observed});s.log=s.log.slice(-8)
   }
   check(!s.stopped)
   s.rev=randomUUID();s.snapshot=snapshot
   return {open:true,rev:s.rev,origin:new URL(networkURL(snapshot.url)).origin,title:snapshot.title,log:s.log,items:snapshot.options.map(({index,title,kind})=>({index,title,kind}))}
  }catch(e){if(!s.browser)sessions.delete(key);throw e}
  finally{s.busy=false}
 }
 return {command,busy:()=>sessions.size>0,close:async()=>{await Promise.all([...sessions.values()].map(s=>{s.stopped=true;return s.browser?.close()}))}}
}
