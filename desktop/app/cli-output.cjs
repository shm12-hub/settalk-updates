'use strict'
const LIMIT=2*1024*1024
function collect(child,login,reason){
 return new Promise((resolve,reject)=>{
  let out='',err='',bytes=0,overflow=false
  const stop=()=>{
   if(overflow)return
   overflow=true
   child.kill('SIGKILL')
   reject(Object.assign(Error('CLI 출력 한도 초과'),{category:'output'}))
  }
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data',chunk=>{
   if(overflow)return
   bytes+=Buffer.byteLength(chunk)
   if(bytes>LIMIT)return stop()
   out+=chunk
  })
  child.stderr.on('data',chunk=>{err=(err+chunk).slice(-1200)})
  child.once('error',reject)
  for(const stream of [child.stdout,child.stderr])stream.once('error',reject)
  child.once('close',(code,signal)=>{
   if(overflow)return
   if(code===0)resolve(login?out+err:out)
   else reject(Object.assign(Error('CLI 실행 실패'),{category:signal==='SIGKILL'?'timeout':reason(err)}))
  })
 })
}
module.exports={collect,LIMIT}
