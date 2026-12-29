import {receive,telegram,decisionKey} from './telegram.mjs'
import {sendWebhook} from './webhook.mjs'
export function bridge(config,desk,enqueue,request=fetch){
 const abort=new AbortController(),signal=abort.signal
 const call=config.kind==='telegram'?telegram(config,request):null
 let offset=0,last='',busy=false
 const errors={message:''}
 async function tick(){
  if(busy||signal.aborted)return
  busy=true
  try{
   const jobs=desk.command({op:'view'}).jobs.filter(j=>j.spaces?.length===1&&j.spaces[0]===config.scope&&!j.post&&j.status==='결과 확인')
   const job=jobs[0],key=job?decisionKey(job):''
   if(!key)last=''
   if(key&&key!==last){
    const text='셋톡 · 결재 대기 '+jobs.length+'건 · '+key.slice(0,6)+' · PC에서 내용을 확인하세요.'
    if(call)await call('sendMessage',{chat_id:config.chat,text,reply_markup:{inline_keyboard:[[{text:'승인',callback_data:'accept:'+key},{text:'반려 및 재검토',callback_data:'revise:'+key}]]}},signal)
    else await sendWebhook(config,text,request)
    last=key
   }
   if(!call||signal.aborted)return
   const updates=await call('getUpdates',{offset,timeout:20,limit:20,allowed_updates:['message','callback_query']},signal)
   for(const item of updates){
    if(signal.aborted)return
    offset=item.update_id+1
    const action=receive(config,item,jobs)
    if(!action)continue
    if(action.decision){
     const receipt='telegram-'+action.key
     if(!desk.decisionSeen(receipt))desk.decide(receipt,action.decision)
    }else if(action.goal)enqueue(action)
   }
   errors.message=''
  }catch{errors.message='연결 또는 처리 상태를 확인하세요.'}finally{busy=false}
 }
 const timer=setInterval(tick,5000);timer.unref();void tick()
 return {errors,stop(){clearInterval(timer);abort.abort()}}
}
