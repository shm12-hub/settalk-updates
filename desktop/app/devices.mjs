import QR from './qr/index.js'
import fs from 'node:fs'
import path from 'node:path'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {gateway} from './remote.mjs'
const run=promisify(execFile)
export function qrData(link){
 const q=new QR(-1,0);q.addData(link);q.make()
 return q.modules.map(row=>row.map(c=>c?'1':'0').join(''))
}
async function ts(args){
 const exe=path.join(process.env.ProgramFiles||'C:\\Program Files','Tailscale','tailscale.exe')
 if(!fs.existsSync(exe))throw Error('PC에 Tailscale을 설치하고 로그인해 주세요.')
 try{return (await run(exe,args,{windowsHide:true,timeout:20000})).stdout}
 catch{throw Error('Tailscale 로그인과 Serve 사용 설정을 확인하세요.')}
}
export async function connect(env,home,session,enable=false,cli=ts){
 const file=path.join(home,'private-origin.txt')
 if(env.gateway?.server.listening){
  if(!await env.gateway.verify())throw Error('개인망 연결과 공개 설정을 확인하세요.')
  return env.origin
 }
 let origin
 if(enable){
  const state=JSON.parse(await cli(['status','--json']))
  const dns=state.Self?.DNSName?.replace(/\.$/,'')
  if(state.BackendState!=='Running'||!/^[-a-z0-9.]+\.ts\.net$/i.test(dns))throw Error('Tailscale에서 로그인하고 MagicDNS를 확인하세요.')
  origin='https://'+dns+':18443'
  const status=JSON.parse(await cli(['serve','status','--json']))||{}
  const host=new URL(origin).host
  const target='http://127.0.0.1:39179'
  if(status.AllowFunnel?.[host])throw Error('공개 포트는 사용할 수 없어요.')
  if(status.TCP?.['18443']){
   if(status.Web?.[host]?.Handlers?.['/']?.Proxy!==target)throw Error('다른 서비스가 18443 포트를 사용 중입니다.')
  }else await cli(['serve','--bg','--https=18443',target])
 }else{
  if(!fs.existsSync(file))return
  origin=fs.readFileSync(file,'utf8').trim()
 }
 const g=gateway(origin,session,path.join(home,'devices.json'))
 let revision=0
 const verify=g.verify=async()=>{
  const seq=++revision
  try{const status=await inspectPrivate(origin,cli);if(seq!==revision)return false;g.block(!status.safe);return status.safe}
  catch{if(seq===revision)g.block(true);return false}
 }
 g.block(true)
 if(!await verify()&&enable)throw Error('개인망 전용 연결을 확인하지 못했습니다.')
 await new Promise((ok,fail)=>g.server.once('error',fail).listen(39179,'127.0.0.1',ok))
 const timer=setInterval(verify,60000);timer.unref();g.server.once('close',()=>clearInterval(timer))
 env.gateway=g;env.origin=origin
 if(enable)fs.writeFileSync(file,origin)
 return origin
}
export async function inspectPrivate(origin,cli=ts){
 const state=JSON.parse(await cli(['status','--json']))
 const version=String(state.Version||'').match(/^\d+\.\d+\.\d+/)?.[0]||'확인 불가'
 const name=state.Self?.DNSName?.replace(/\.$/,'')
 if(!origin)return {version,safe:false,message:'개인망 연결 전'}
 const host=new URL(origin).host
 const status=JSON.parse(await cli(['serve','status','--json']))||{}
 const exposed=Object.entries(status.AllowFunnel||{}).some(([key,on])=>on&&key===host)
 const proxy=status.Web?.[host]?.Handlers?.['/']?.Proxy
 const safe=!exposed&&state.BackendState==='Running'&&origin==='https://'+name+':18443'&&proxy==='http://127.0.0.1:39179'&&status.TCP?.['18443']?.HTTPS===true
 return {version,safe,message:exposed?'공개 공유 감지 · 연결 차단':safe?'개인망 전용 경로 확인':'Serve 주소와 연결 상태 확인 필요'}
}
