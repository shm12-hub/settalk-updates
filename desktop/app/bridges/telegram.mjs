import {limitedStream} from '../providers/index.mjs'
import {guard} from '../sensitive.mjs'
import {fingerprint} from '../triggers.mjs'
export function telegram(config,request=fetch){
 if(!/^\d+:[\w-]{20,}$/.test(config.token)||!/^\d{1,18}$/.test(config.chat))throw Error('봇 토큰과 개인 채팅 번호를 확인하세요.')
 return async(method,data,signal)=>{
  const r=await request('https://api.telegram.org/bot'+config.token+'/'+method,{method:'POST',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(35000)].filter(Boolean)),headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  if(!r.ok)throw Error('Telegram 응답 실패')
  const v=JSON.parse(await limitedStream(r.body,256000))
  if(!v.ok)throw Error('Telegram 요청 실패')
  return v.result
 }
}
export function decisionKey(job){return fingerprint(job.id+':'+job.rev).slice(0,28)}
export function receive(config,item,jobs,now=Date.now()){
 const cb=item.callback_query,m=cb?.message||item.message
 if(!m||m.chat?.type!=='private'||String(m.chat.id)!==config.chat||String((cb||m).from?.id)!==config.chat)return
 const age=now-m.date*1000
 if(!(age>=0&&age<600000&&m.date*1000>=config.since))return
 if(!cb){
  if(config.commands&&m.text?.startsWith('/task '))return {key:fingerprint(config.chat+':'+item.update_id),goal:guard(m.text.slice(6).trim().slice(0,1000))}
  return
 }
 const match=/^(accept|revise):([0-9a-f]{28})$/.exec(cb.data)
 const j=match&&jobs.find(j=>decisionKey(j)===match[2]&&j.status==='결과 확인'&&!j.post&&j.spaces?.length===1&&j.spaces[0]===config.scope)
 if(!j)return
 return {key:match[2],decision:{id:j.id,rev:j.rev,op:match[1],index:j.tasks.length-1,text:'대표 반려 · 근거와 결론을 다시 검토하세요.'}}
}
