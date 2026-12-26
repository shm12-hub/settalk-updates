import fs from 'node:fs'
import manifest from './package.json' with {type:'json'}
import path from 'node:path'
const labels={
 ui:'화면 동작 오류',asyncUI:'비동기 처리 오류',
 sync:'동기화 재시도',conflict:'다른 PC 연결 감지',resume:'동기화 재개',connected:'동기화 복구',
 backup:'백업 확인 필요',update:'업데이트 확인 실패',desk:'비서실 저장 오류',feed:'대화 기록 확인 필요',
 timeout:'직원 응답 시간 초과',limit:'응답 분량 초과',worker:'직원 연결 확인 필요',source:'자료 수집 오류'
}
export function diagnostics(home,version=manifest.version){
 const file=path.join(home,'health.json')
 const valid=e=>e&&Object.hasOwn(labels,e.code)&&Number.isSafeInteger(e.at)&&Number.isSafeInteger(e.count)
 let events=[],saved=true
 try{
  if(fs.existsSync(file)&&fs.statSync(file).size<65536)
   events=JSON.parse(fs.readFileSync(file,'utf8')).filter(valid).slice(-80).map(({at,code,count,version:v})=>({at,code,count,version:typeof v==='string'&&/^\d+\.\d+\.\d+$/.test(v)?v:''}))
 }catch{saved=false}
 function record(code){
  if(!Object.hasOwn(labels,code))return
  const now=Date.now(),last=events.at(-1)
  if(last?.code===code&&last.version===version&&now>=last.at&&now-last.at<60000){
   last.count++
  }else events.push({code,at:now,count:1,version})
  if(events.length>80)events.shift()
  try{
   fs.writeFileSync(file+'.tmp',JSON.stringify(events),{mode:0o600})
   fs.renameSync(file+'.tmp',file);saved=true
  }catch{saved=false}
 }
 return {record,history:()=>events.map(({at,code,count,version:v})=>({name:labels[code],at,count,current:v===version})),view:()=>({saved,uptime:Math.floor(process.uptime()),rss:Math.round(process.memoryUsage().rss/1048576),
  events:events.slice(-15).reverse().map(({code,at,count})=>({name:labels[code],at,count}))})}
}
