// All push delivery stops at the injected transport. HTTP traffic stays on loopback.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {verify,createPublicKey} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import http from 'node:http'
import {gateway} from '../desktop/app/remote.mjs'
import {watchNotices} from '../desktop/app/push.mjs'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'push-test-')),file=path.join(home,'devices.json')
const origin='https://mock.example.ts.net:18443',host=new URL(origin).host
const deliveries=[]
let expired=false
async function transport(url,options){
 deliveries.push({url,options})
 return new Response(null,{status:expired?410:201})
}
let g
async function start(){
 g=gateway(origin,'fake',file,transport)
 g.server.listen(0,'127.0.0.1');await once(g.server,'listening')
}
function post(route,cookie,data,pair){
 return new Promise((resolve,reject)=>{
  const r=http.request({host:'127.0.0.1',port:g.server.address().port,path:route,method:'POST',
   headers:{host,origin,cookie,'content-type':'application/json','x-pair':pair||'',connection:'close'}},res=>{
    let body=''
    res.on('data',part=>body+=part);res.on('end',()=>resolve({status:res.statusCode,json:()=>JSON.parse(body),cookie:res.headers['set-cookie']?.[0].split(';')[0]}))
   })
  r.on('error',reject);r.end(JSON.stringify(data))
 })
}
const device=async role=>(await post('/local/pair','',{},new URL(g.pair(role).link).hash.slice(6))).cookie
const api=(cookie,op,address)=>post('/local/push',cookie,{op,address})
const addr='https://web.push.apple.com/abc'
try{
 await start()
 const a=await device(true),b=await device(true),view=await device('view')
 assert.equal(g.subscribed(),false)
 assert.equal((await api(view,'key')).status,403)
 assert.equal((await api('','enable',addr)).status,403)
 for(const address of ['https://127.0.0.1/a','https://web.push.apple.com.evil.invalid/a','http://web.push.apple.com/a'])
  assert.equal((await api(a,'enable',address)).status,403)
 const key=(await api(a,'key')).json().key
 assert.equal((await api(a,'enable',addr)).status,200)
 assert.equal((await api(b,'enable',addr+'2')).status,200)
 assert(!JSON.stringify(g.list()).includes(addr))
 const job={id:'hidden',goal:'private',status:'실행 중'}
 const task={id:job.id,status:'실행 중'}
 const contexts=[{desk:{noticeStates:()=>[task]},projects:async()=>job}]
 const poll=watchNotices(()=>g,()=>contexts)
 await poll();assert.equal(deliveries.length,0)
 job.status='명령 승인 대기';await poll();await poll()
 assert.equal(deliveries.length,2)
 const {options}=deliveries[0]
 assert.equal(options.body,undefined);assert.equal(options.redirect,'error')
 const token=options.headers.Authorization.split('t=')[1].split(',')[0]
 const [head,claims,sig]=token.split('.'),bytes=Buffer.from(key,'base64url')
 const pub=createPublicKey({format:'jwk',key:{kty:'EC',crv:'P-256',x:bytes.subarray(1,33).toString('base64url'),y:bytes.subarray(33).toString('base64url')}})
 assert(verify('sha256',Buffer.from(head+'.'+claims),{key:pub,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')))
 assert.equal(JSON.parse(Buffer.from(claims,'base64url')).aud,'https://web.push.apple.com')
 assert.doesNotMatch(JSON.stringify(options),/private|hidden/)
 await api(a,'disable');task.status='결과 확인';await poll()
 assert.deepEqual(deliveries.map(d=>d.url),[addr,addr+'2',addr+'2'])
 g.block(true);await g.notify();assert.equal(deliveries.length,3)
 await new Promise(r=>g.server.close(r));await start()
 assert.equal((await api(b,'status')).json().enabled,true)
 assert.equal((await api(b,'enable',addr)).status,403)
 expired=true;await g.notify();assert(!g.subscribed())
 expired=false
 const c=await device(true)
 assert.equal((await api(c,'key')).json().key,key)
 await api(c,'enable',addr)
 g.revoke(g.list().at(-1).id);await g.notify();assert.equal(deliveries.length,4)
 console.log('PASS local gateway, two devices, VAPID verification, empty body, expiry, revocation and restart')
 const events={},alerts=[],pref=new Map()
 let permission=true,consent=false,subscription,requests=0,opened
 const manager={getSubscription:async()=>subscription,subscribe:async opts=>{
  assert.equal(opts.userVisibleOnly,true);assert.equal(opts.applicationServerKey.length,65)
  return subscription={endpoint:addr,unsubscribe:async()=>{subscription=null;return true}}
 }}
 const registration={pushManager:manager,showNotification:async(...args)=>alerts.push(args)}
 const caches={open:async()=>({put:async k=>pref.set(k,true),match:async k=>pref.get(k)}),delete:async()=>pref.clear()}
 const ui=fs.readFileSync('desktop/app/public/personal.js','utf8')
 const d=await device(true)
 const toggle=vm.runInNewContext(ui.slice(ui.indexOf('let noticeBusy'))+'\ntoggleCompanion',{
  localStorage:{getItem:k=>pref.get(k),setItem:(k,v)=>pref.set(k,v),removeItem:k=>pref.delete(k)},
  isManagedDevice:true,window:{Notification:true,PushManager:true,caches},caches,
  navigator:{serviceWorker:{register:async()=>{},ready:Promise.resolve(registration),getRegistration:async()=>registration}},
  Notification:{requestPermission:async()=>permission?'granted':'denied'},inlineCheck:async()=>consent,officeNotice:()=>{},
  atob,Response,AbortSignal,fetch:async(route,opts)=>{
   requests++;const r=await post(route,d,JSON.parse(opts.body));return {ok:r.status===200,json:r.json}
  }
 })
 vm.runInNewContext(fs.readFileSync('desktop/app/public/notice-worker.js','utf8'),{URL,caches,self:{registration,location:{origin},
  clients:{matchAll:async()=>[],openWindow:url=>opened=url},addEventListener:(name,handler)=>events[name]=handler}})
 const fire=name=>new Promise(resolve=>events[name]({notification:{close(){}},data:{text:()=>'private'},waitUntil:resolve}))
 await toggle();consent=true;permission=false;await toggle();assert.equal(requests,0)
 permission=true;await Promise.all([toggle(),toggle()]);assert.equal(requests,2);assert(g.subscribed())
 await fire('push');assert.equal(alerts.length,1);assert.doesNotMatch(JSON.stringify(alerts),/private|hidden/)
 await fire('notificationclick');assert.equal(opened,origin+'/office.html?manage=1')
 await toggle();assert(!g.subscribed());assert(!subscription);await fire('push');assert.equal(alerts.length,1)
 console.log('PASS simulated mobile consent, denial, subscribe once, masked background alert, open app and unsubscribe')
}finally{
 if(g?.server.listening)await new Promise(resolve=>g.server.close(resolve))
 await fs.promises.rm(home,{recursive:true,force:true,maxRetries:6,retryDelay:120})
}
