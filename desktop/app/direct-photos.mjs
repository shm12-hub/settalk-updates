import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {sessionStore} from './session-store.mjs'
import {office,applyProfilePhotos} from './worker/office.js'
import {photoTunnel} from './photo-tunnel.mjs'
const site='https://settalk-office-7q4m.shm3754.chatgpt.site',uid='settalk-personal'
const codeOK=code=>/^stpd1\.[a-f0-9]{64}\.[a-f0-9-]{72}$/.test(code||'')
export function directPhotos(env,{store,makeTunnel=photoTunnel,fetcher=fetch,interval=15000}={}){
 const dir=path.join(env.dir,'direct-photos');fs.mkdirSync(dir,{recursive:true,mode:0o700})
 store??=sessionStore(dir)
 let saved=null,origin='',tunnel=null,server=null,starting=null,closed=false,error='',pendingUntil=0,active=0,heartbeating=false,generation=0
 try{saved=store.read()}catch{error='PC 사진 연결 정보를 다시 확인하세요.'}
 const status=()=>({connected:!!saved&&codeOK(saved.refresh),online:!!origin,error})
 async function request(op,data){
  const r=await fetcher(site+'/api/profile-direct-'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error('계정과 PC의 직접 사진 연결을 다시 확인하세요.')
 }
 function receiver(){
  return http.createServer(async(req,res)=>{
   const json=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value))}
   if(closed||req.method!=='POST'||!saved||req.headers.authorization!=='Bearer '+saved.access)return json({error:'직원 사진 접근 권한이 없습니다.'},403)
   if(!['/offer','/photo','/paired'].includes(req.url)||!req.headers['content-type']?.startsWith('application/json'))return json({},404)
   active++
   try{
    let size=0;const chunks=[]
    for await(const chunk of req){size+=chunk.length;if(size>30000)return json({error:'사진 크기를 확인하세요.'},413);chunks.push(chunk)}
    const d=JSON.parse(Buffer.concat(chunks).toString())
    if(req.url==='/paired'){
     if(Date.now()>pendingUntil||!codeOK(d.code))throw Error('PC 연결 시간이 지났어요. PC에서 다시 연결하세요.')
     const next={...saved,refresh:d.code,owner:'linked'};store.write(next);saved=next;pendingUntil=0;error='';return json({ok:true})
    }
    const state=await office(env.DB,uid,'state',{})
    const people=state.team.filter(a=>a.kind==='guest'&&['dot','browser'].includes(a.provider))
    if(req.url==='/offer')return json({title:state.title,team:people.map(a=>({id:a.id,name:a.name,provider:a.provider}))})
    const person=people.find(a=>a.id===d.id&&a.provider===d.provider)
    if(!person)throw Error('PC에 등록된 직원을 확인하세요.')
    if(d.read===true)return json({portrait:person.portrait||''})
    const portrait=d.remove===true?'':d.portrait
    if(typeof portrait!=='string')throw Error('사진을 선택하세요.')
    await applyProfilePhotos(env.DB,uid,[{id:person.id,provider:person.provider,portrait}])
    return json({ok:true})
   }catch(e){json({error:/[가-힣]/.test(e.message)?e.message:'사진 등록을 다시 시도하세요.'},400)}
   finally{active--}
  })
 }
 async function open(){
  if(closed)throw Error('PC 셋톡을 다시 열어 주세요.')
  if(origin)return
  if(starting)return starting
  const current=generation
  starting=(async()=>{
   if(!server){server=receiver();server.listen(0,'127.0.0.1');await once(server,'listening')}
   const created=await makeTunnel(server.address().port,()=>{if(current===generation){origin='';tunnel=null}})
   if(closed||current!==generation){created.close();return}
   if(!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(created.origin)){created.close();throw Error('PC 접속 주소를 확인하세요.')}
   tunnel=created;origin=created.origin;error=''
  })().finally(()=>starting=null)
  return starting
 }
 async function tick(){
  if(closed||heartbeating||!saved||!codeOK(saved.refresh))return
  heartbeating=true;const current=generation
  try{await open();if(closed||current!==generation||!origin)return;await request('heartbeat',{code:saved.refresh,origin});if(current===generation)error=''}
  catch{if(current===generation)error='PC 사진 직접 연결 재시도 중'}
  finally{heartbeating=false}
 }
 async function command(d){
  if(d.op==='status')return status()
  if(d.op==='connect'){
   if(!saved){const next={access:randomBytes(32).toString('hex'),refresh:'pending',owner:'pending',device:'direct-photos',expires:Date.now()+3650*86400000};store.write(next);saved=next}
   await open();pendingUntil=Date.now()+600000
   return {...status(),link:site+'/direct-profile-link.html#'+new URLSearchParams({origin,key:saved.access})}
  }
  if(d.op==='disconnect'){
   if(active||starting)throw Error('사진 저장이 끝난 뒤 다시 시도하세요.')
   generation++;const prior=saved;origin='';tunnel?.close();tunnel=null;server?.close();server=null
   store.clear();saved=null;pendingUntil=0;error=''
   if(codeOK(prior?.refresh))try{await request('disconnect',{code:prior.refresh})}catch{}
   return status()
  }
  throw Error('PC 사진 연결 작업을 확인하세요.')
 }
 const timer=setInterval(tick,interval);timer.unref();tick()
 return {command,tick,busy:()=>active>0||!!starting,close(){closed=true;generation++;clearInterval(timer);tunnel?.close();server?.closeAllConnections();server?.close()},get origin(){return origin}}
}
