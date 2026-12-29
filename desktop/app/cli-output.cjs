'use strict'
const LIMIT=2*1024*1024
function collect(child,login,reason,event){
 let rest=''
 function consume(chunk){
  if(!event)return
  const lines=(rest+chunk).split('\n');rest=lines.pop()
  for(const line of lines){
   try{
    const value=JSON.parse(line)
    const type=value.type||value.event
    const stage=['error','turn.failed'].includes(type)?'오류':type==='tool_call'||['command_execution','mcp_tool_call'].includes(value.item?.type)?'도구 작업':
     type==='delta'||value.item?.type==='agent_message'?'답변 작성':type==='result'||type==='turn.completed'?'응답 완료':'처리 중'
    event(stage,value)
   }catch{}
  }
 }
 return new Promise((resolve,reject)=>{
  let out='',err='',bytes=0,overflow=false
  const stop=()=>{
   if(overflow)return
   overflow=true
   require('./process-tree.cjs')(child)
   reject(Object.assign(Error('CLI 출력 한도 초과'),{category:'output'}))
  }
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data',chunk=>{
   if(overflow)return
   bytes+=Buffer.byteLength(chunk)
   if(bytes>LIMIT)return stop()
   consume(chunk);out+=chunk
  })
  child.stderr.on('data',chunk=>{err=(err+chunk).slice(-1200)})
  child.once('error',reject)
  for(const stream of [child.stdout,child.stderr])stream.once('error',reject)
  child.once('close',(code,signal)=>{
   if(overflow)return
   if(rest)consume('\n')
   if(code===0)resolve(login?out+err:out)
   else reject(Object.assign(Error('CLI 실행 실패'),{category:signal==='SIGKILL'?'timeout':reason(err)}))
  })
 })
}
module.exports={collect,LIMIT}
