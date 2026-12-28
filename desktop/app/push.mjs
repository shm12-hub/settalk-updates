// Empty Web Push messages. No job content, identifiers, keys or URLs in the payload.
import fs from 'node:fs'
import {generateKeyPairSync,createPrivateKey,createPublicKey,sign} from 'node:crypto'

export function endpoint(value){
 if(typeof value!=='string'||value.length>2048||
    !/^https:\/\/(?:web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)\/[A-Za-z0-9_:/=-]+$/.test(value))throw Error('지원하지 않는 알림 주소')
 return value
}
export function sender(file,request=fetch){
 let privateKey,publicKey
 function key(){
  if(publicKey)return publicKey
  if(file&&fs.existsSync(file))privateKey=createPrivateKey(fs.readFileSync(file))
  else{
   privateKey=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey
   if(file)fs.writeFileSync(file,privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600,flag:'wx',flush:true})
  }
  const {x,y}=createPublicKey(privateKey).export({format:'jwk'})
  publicKey=Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64url')
  return publicKey
 }
 async function send(address,signal){
  const url=new URL(endpoint(address)),k=key()
  const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
  const token=encode({typ:'JWT',alg:'ES256'})+'.'+encode({aud:url.origin,exp:Math.floor(Date.now()/1000)+3600,sub:'https://github.com/shm12-hub/settalk-updates'})
  const signature=sign('sha256',Buffer.from(token),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
  const r=await request(url.href,{method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),
   headers:{TTL:'60',Topic:'settalk',Authorization:'vapid t='+token+'.'+signature+', k='+k}})
  await r.body?.cancel()
  return r.status
 }
 return {key,send}
}

export function watchNotices(gateway,contexts){
 const ids=new WeakMap()
 let prior,running=false,owner,seq=0
 return async()=>{
  const g=gateway()
  if(running)return
  if(!g?.subscribed()){prior=undefined;return}
  running=true
  try{
   const current=new Map()
   for(const c of contexts()){
    const jobs=c.desk.noticeStates()
    const project=await c.projects({op:'all-live'})
    if(!ids.has(c))ids.set(c,++seq)
    const office=ids.get(c)
    for(const j of jobs)current.set(office+'/desk/'+j.id,j.status)
    for(const item of [].concat(project||[]))current.set(office+'/project/'+item.id,item.status)
   }
   const changed=owner===g&&prior&&[...current].some(([id,state])=>prior.get(id)!==state&&
    ['승인 대기','명령 승인 대기','결과 확인','완료','확정','반영 완료','실행 완료','Instagram 게시 완료'].includes(state))
   prior=current;owner=g
   if(changed)await g.notify()
  }finally{running=false}
 }
}
