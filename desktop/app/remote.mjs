import {sender,endpoint} from './push.mjs'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
// A separate loopback listener for a user-configured private HTTPS reverse proxy.
// Only authenticated office operations can cross this boundary. No PC controls.
import http from 'node:http'
import {randomBytes} from 'node:crypto'
const secret=()=>randomBytes(32).toString('hex')
export function gateway(origin,session,file,request,localPort=39178){
 const u=new URL(origin)
 if(u.origin!==origin||u.protocol!=='https:'||u.username||u.password)throw Error('개인 HTTPS 주소를 확인하세요.')
 let code='',until=0,extended=false,role='',label='',blocked=false
 const hash=t=>createHash('sha256').update(origin+'|'+t).digest('hex')
 const devices=new Map(),meta=new Map(),recent=new Map()
 const idOf=k=>hash('device:'+k).slice(0,20)
 const mode=k=>k.startsWith('manage:')?'manage':k.startsWith('view:')?'view':k.startsWith('work:')?'work':'legacy'
 if(file&&fs.existsSync(file))for(const [key,until,info] of JSON.parse(fs.readFileSync(file,'utf8')))if(until>Date.now()){devices.set(key,until);if(info)meta.set(key,info)}
 function save(){
  for(const [key,until] of devices)if(until<=Date.now())devices.delete(key)
  if(file){
   fs.writeFileSync(file+'.tmp',JSON.stringify([...devices].map(([k,expiry])=>[k,expiry,meta.get(k)])),{mode:0o600,flush:true})
   fs.renameSync(file+'.tmp',file)
  }
 }
 const push=sender(file&&file+'.vapid.pem',request)
 const active=new Map()
 function disable(k){
  active.get(k)?.abort()
  const entry=meta.get(k)
  if(entry)delete entry.push
 }
 function enabled(k){
  return !blocked&&mode(k)==='manage'&&devices.get(k)>Date.now()&&meta.get(k)?.push?.origin===origin
 }
 async function notify(){
  await Promise.all([...devices.keys()].filter(enabled).map(async k=>{
   if(active.has(k))return
   const task=new AbortController(),address=meta.get(k).push.address
   active.set(k,task)
   try{
    const code=await push.send(address,task.signal)
    if([404,410].includes(code)&&!task.signal.aborted&&meta.get(k)?.push?.address===address){disable(k);save()}
   }catch{/* Never log capability URLs or retry a possibly delivered message. */}
   finally{active.delete(k)}
  }))
 }
 const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const reject=()=>{res.writeHead(403,{'content-type':'application/json'});res.end('{"error":"기기 연결을 다시 해 주세요."}')}
  if(req.url.startsWith('//')||req.headers.host!==u.host||req.headers.origin&&req.headers.origin!==origin||!/^\/[a-zA-Z0-9_.\/?=&-]*$/.test(req.url)||req.url.includes('..'))return reject()
  if(blocked)return reject()
  const name=req.url.split('?')[0]
  const cookie=req.headers.cookie?.match(/(?:^|; *)__Host-settalk=([a-f0-9]{64})(?:;|$)/)?.[1]
  if(name==='/local/'+'pair'&&req.method==='POST'&&code&&Date.now()<until&&req.headers['x-pair']===code){
   code='';const token=secret(),key=(role?role+':':'')+hash(token),now=Date.now()
   if(cookie)disable('manage:'+hash(cookie))
   devices.set(key,now+30*86400000)
   meta.set(key,{label:label||'개인 기기',since:now,last:now})
   recent.set(key,now+15*60000)
   try{save()}catch{devices.delete(key);return reject()}
   res.setHeader('Set-Cookie','__Host-settalk='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000')
   res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({ok:true}));return
  }
  const headers={'x-remote-device':'1',host:'127.0.0.1:'+localPort}
  for(const k of ['content-type','content-length','x-settalk-action'])if(req.headers[k])headers[k]=req.headers[k]
  const valid=cookie&&(req.method==='GET'||req.headers.origin===origin)&&!req.headers['x-guest']
  const key=valid&&['manage:','view:','work:',''].map(p=>p+hash(cookie)).find(k=>devices.get(k)>Date.now())
  const manage=key&&mode(key)==='manage'
  if(key){
   const now=Date.now(),info=meta.get(key)||{label:'기존 기기'}
   if(!info.last||now-info.last>=60000){
    meta.set(key,{...info,last:now});try{save()}catch{return reject()}
   }
   if(name.startsWith('/api/')&&name!=='/api/state'){
    if(mode(key)==='view'||!['/api/send','/api/board','/api/read','/api/seen'].includes(name))return reject()
    if(name==='/api/board'&&!(recent.get(key)>now))return reject()
   }
   if(manage&&recent.get(key)>now)headers['x-settalk-recent']='1'
  }
  if(name==='/local/push'){
   if(!manage||req.method!=='POST'||req.headers['content-type']!=='application/json')return reject()
   try{
    let body=''
    for await(const part of req){body+=part;if(body.length>4096)return reject()}
    if(blocked||!(devices.get(key)>Date.now()))return reject()
    const {op,address}=JSON.parse(body)
    const result={}
    if(op==='disable'){disable(key);save()}
    else if(op==='status')result.enabled=enabled(key)
    else if(!(recent.get(key)>Date.now()))return reject()
    else if(op==='key')result.key=push.key()
    else if(op==='enable'){
     endpoint(address)
     const before=new Map()
     for(const [k,v] of meta)if(v.push?.address===address||k===key){before.set(k,v.push);disable(k)}
     meta.get(key).push={origin,address}
     try{save()}catch(e){for(const [k,v] of before)meta.get(k).push=v;throw e}
    }else return reject()
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(result));return
   }catch{return reject()}
  }
  const allowed=manage&&req.method==='POST'&&['/local/room-feed','/local/secretary'].includes(name)
  if(!allowed&&(name.startsWith('/local/')||name==='/open'||name.startsWith('/api/model-')||!name.startsWith('/api/')&&req.method!=='GET'))return reject()
  if(key)headers['x-office']=session
  if(manage){
   headers['x-remote-device']='managed'
   for(const k of ['x-settalk-office','x-settalk-space'])if(req.headers[k])headers[k]=req.headers[k]
  }else if(req.headers['x-settalk-office']||req.headers['x-settalk-space'])return reject()
  const proxy=http.request({hostname:'127.0.0.1',port:localPort,path:req.url,method:req.method,headers},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)})
  proxy.on('error',()=>res.destroy());req.pipe(proxy)
 })
 server.once('close',()=>{blocked=true;for(const task of active.values())task.abort()})
 return {server,notify,subscribed:()=>[...devices.keys()].some(enabled),
 block(value){blocked=value;if(value){code='';for(const task of active.values())task.abort()}},
 list(){return [...devices].filter(([,expiry])=>expiry>Date.now()).map(([k,expiry])=>({id:idOf(k),role:mode(k),expiry,label:meta.get(k)?.label,since:meta.get(k)?.since,last:meta.get(k)?.last}))},
 pair(manage=false,title=''){
  if(blocked)throw Error('개인망 공개 설정을 확인하세요.')
  extended=manage===true||manage==='manage';role=extended?'manage':['work','view'].includes(manage)?manage:''
  label=String(title).trim().slice(0,30);code=secret();until=Date.now()+300000;return {link:origin+'/office.html'+(extended?'?manage=1':'')+'#pair='+code}},revoke(id){
  if(id!==undefined){
   const key=[...devices.keys()].find(k=>idOf(k)===id)
   if(!key)throw Error('기기 목록을 새로고침하세요.')
   disable(key);devices.delete(key);meta.delete(key);recent.delete(key)
  }else{for(const k of devices.keys())disable(k);devices.clear();meta.clear();recent.clear();code=''}
  save();return {ok:true}
 }}
}
