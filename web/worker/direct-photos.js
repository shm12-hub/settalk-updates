const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('')
const ensure=(ok,message='PC 사진 연결을 확인하세요.')=>{if(!ok)throw Error(message)}
export function directOrigin(value){
 ensure(typeof value==='string'&&/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(value))
 return value
}
async function remote(bridge,op,data={},fetcher=fetch){
 const response=await fetcher(directOrigin(bridge.origin)+'/'+op,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+bridge.secret},body:JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(10000)})
 ensure(response.ok,'PC 셋톡이 실행 중인지 직접 사진 연결 상태를 확인하세요.')
 const text=await response.text();ensure(text.length<1100000)
 return JSON.parse(text)
}
export async function directPhotoControl(DB,uid,op,d,fetcher=fetch){
 let room,updateHash
 if(op==='heartbeat'||op==='disconnect'){
  const parts=String(d.code||'').split('.')
  ensure(parts.length===3&&parts[0]==='stpd1'&&/^[a-f0-9]{64}$/.test(parts[1])&&/^[a-f0-9-]{72}$/.test(parts[2]))
  room=parts[1];updateHash=await hash(parts[2])
 }else{ensure(uid);room=await hash('office:'+uid)}
 const offer=op==='link'?await remote({origin:directOrigin(d.origin),secret:d.secret},'offer',{},fetcher):null
 for(let n=0;n<5;n++){
  const row=await DB.prepare('SELECT rev,data FROM offices WHERE id=?').bind(room).first();ensure(row)
  const state=JSON.parse(row.data)
  if(op==='status')return {connected:!!state.directProfileBridge}
  if(op==='heartbeat'||op==='disconnect'){
   ensure(state.directProfileBridge?.updateHash===updateHash)
   if(op==='disconnect')delete state.directProfileBridge
   else state.directProfileBridge.origin=directOrigin(d.origin)
  }else if(op==='link'){
   ensure(typeof d.secret==='string'&&/^[a-f0-9]{64}$/.test(d.secret))
   ensure(Array.isArray(offer?.team)&&offer.team.length<=50)
   const mapping=[],used=new Set()
   for(const agent of state.team.filter(a=>a.kind==='guest'&&['dot','browser'].includes(a.provider))){
    const same=offer.team.filter(a=>a.provider===agent.provider&&(a.id===agent.id||a.name===agent.name))
    const pc=same.find(a=>a.id===agent.id)||(same.length===1?same[0]:null)
    if(!pc||used.has(pc.id))continue
    used.add(pc.id);mapping.push({web:agent.id,pc:pc.id,provider:agent.provider})
   }
   ensure(mapping.length,'이름과 종류가 일치하는 PC 직원이 없어요.')
   const key=crypto.randomUUID()+crypto.randomUUID()
   const bridge={origin:d.origin,secret:d.secret,mapping,updateHash:await hash(key)}
   // Move previously uploaded photos only after the PC acknowledges each write.
   for(const link of mapping){
    const agent=state.team.find(a=>a.id===link.web)
    if(agent.portrait)await remote(bridge,'photo',{id:link.pc,provider:link.provider,portrait:agent.portrait},fetcher)
    delete agent.portrait;agent.photoRevision=crypto.randomUUID()
   }
   state.directProfileBridge=bridge
   delete state.profileLinks
   const result=await DB.prepare('UPDATE offices SET data=?,rev=rev+1 WHERE id=? AND rev=?').bind(JSON.stringify(state),room,row.rev).run()
   if(!result.meta.changes)continue
   await remote(bridge,'paired',{code:'stpd1.'+room+'.'+key},fetcher)
   return {ok:true,names:mapping.map(a=>state.team.find(t=>t.id===a.web).name)}
  }else throw Error('사진 연결 요청을 확인하세요.')
  const result=await DB.prepare('UPDATE offices SET data=?,rev=rev+1 WHERE id=? AND rev=?').bind(JSON.stringify(state),room,row.rev).run()
  if(result.meta.changes)return {ok:true}
 }
 throw Error('다른 변경이 있어 잠시 후 다시 연결하세요.')
}
export async function forwardDirectPhoto(DB,uid,op,d,office,fetcher=fetch){
 if(typeof d.ticket!=='string')return null
 const actor=await office(DB,uid,'state',{ticket:d.ticket})
 const room=d.ticket.split('.')[0]
 const row=await DB.prepare('SELECT data FROM offices WHERE id=?').bind(room).first()
 const bridge=row&&JSON.parse(row.data).directProfileBridge
 const link=bridge?.mapping.find(a=>a.web===actor.id&&a.provider===actor.provider)
 if(op==='portrait'){
  ensure(link,'PC 셋톡에서 에이전트 사진 직접 받기를 연결하세요.')
  ensure(!d.id||d.id===actor.id,'본인 프로필만 변경할 수 있어요.')
  return remote(bridge,'photo',{id:link.pc,provider:link.provider,...(d.remove===true?{remove:true}:{portrait:d.portrait})},fetcher)
 }
 if(!link)return actor
 try{
  const result=await remote(bridge,'photo',{id:link.pc,provider:link.provider,read:true},fetcher)
  return {...actor,portrait:result.portrait||'',directPhoto:true}
 }catch{return {...actor,portrait:'',directPhoto:true,photoOffline:true}}
}
