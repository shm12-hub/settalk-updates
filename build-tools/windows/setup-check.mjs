// Installer only. Never send a session to an unidentified listener or a replacement socket.
import http from 'node:http'
import net from 'node:net'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'

const host='127.0.0.1'
async function owner(peer){
 if(process.platform!=='win32'||!Number.isInteger(peer))return false
 const script=`$ErrorActionPreference='Stop'
 $link=Get-NetTCPConnection -State Established -LocalAddress 127.0.0.1 -LocalPort 39178 -RemoteAddress 127.0.0.1 -RemotePort ${peer}
 $srv=Get-CimInstance Win32_Process -Filter ('ProcessId='+$link.OwningProcess)
 $boot=Get-CimInstance Win32_Process -Filter ('ProcessId='+$srv.ParentProcessId)
 if($srv.Name -ne 'node.exe' -or $boot.Name -ne 'node.exe' -or $srv.ExecutablePath -ne $boot.ExecutablePath){exit 1}
 if($srv.CommandLine -notmatch '\\s"?server\\.mjs"?$' -or $boot.CommandLine -notmatch '(?:\\s|[\\\\/])"?boot\\.mjs"?$'){exit 1}
 if((Invoke-CimMethod -InputObject $srv -MethodName GetOwnerSid).Sid -ne [Security.Principal.WindowsIdentity]::GetCurrent().User.Value){exit 1}
 'verified'`
 const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const {stdout}=await promisify(execFile)(ps,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:15000})
 return stdout.trim()==='verified'
}
function available(port){
 return new Promise(resolve=>{
  const socket=net.connect({host,port})
  const end=free=>{socket.destroy();resolve(free)}
  socket.setTimeout(900,()=>end(false))
  socket.once('connect',()=>end(false))
  socket.once('error',e=>end(e.code==='ECONNREFUSED'))
 })
}
export async function checkSetup(quit,{port=39178,verify=owner,home=os.homedir()}={}){
 if(await available(port))return 0
 const agent=new http.Agent({keepAlive:true,maxSockets:1})
 const origin='http://'+host+':'+port
 let session,channel
 // The only TCP connection is opened before the identity check.
 const call=(route,dev=false)=>new Promise((resolve,reject)=>{
  const headers={origin}
  if(session)Object.assign(headers,{'x-office':session,'content-type':'application/json','x-settalk-space':dev?'development':'main'})
  const req=http.request(origin+route,{agent,headers,method:session?'POST':'GET'},res=>{
   let data=''
   res.setEncoding('utf8')
   res.on('data',part=>{data+=part;if(data.length>16000000)res.destroy(Error('size'))})
   res.on('error',reject)
   res.on('end',()=>{
    try{if(res.statusCode!==200)throw Error('status');resolve(session?JSON.parse(data):data)}
    catch(e){reject(e)}
   })
  })
  req.setTimeout(6500,()=>req.destroy(Error('timeout')))
  req.on('error',reject)
  req.end(session?(route==='/local/quit'?'{"install":true}':'{}'):undefined)
 })
 try{
  // Verify the Windows process before making any HTTP request.
  const socket=net.connect({host,port})
  try{
   await new Promise((resolve,reject)=>{socket.once('connect',resolve);socket.once('error',reject);socket.setTimeout(18000,()=>socket.destroy(Error('timeout')))})
   if(!await verify(socket.localPort)||socket.destroyed)return 11
   socket.setTimeout(0)
   agent.createConnection=()=>{if(channel)throw Error('connection changed');return channel=socket}
   const html=await call('/office.html')
   if(!/<title>셋톡 · 개인용 [0-9.]+<\/title>/.test(html)||!html.includes('/personal.js'))return 11
   if(!quit)return 10
   const key=fs.readFileSync(path.join(home,'.settalk','personal-v3','instance'),'utf8')
   if(!/^[a-f0-9]{64}$/.test(key))return 12
   session=key
   const update=await call('/local/update')
   if(!/^\d+\.\d+\.\d+$/.test(update.version))return 12
   if(update.checking)return 13
   for(const dev of [false,true]){
    const s=await call('/api/state',dev)
    if(s.me!=='me'||!Array.isArray(s.log))return 12
    if(s.job?.running||s.log.some(m=>(m.broadcast||[m.chat]).some(c=>c?.status==='working')))return 13
   }
   const result=await call('/local/quit')
   if(!result.ok)return result.busy?13:12
  }finally{socket.destroy()}
  for(let i=0;i<60;i++){await wait(200);if(await available(port))return 0}
  return 14
 }catch{return session?12:11}finally{agent.destroy()}
}
if(process.argv[1]===import.meta.filename)process.exitCode=await checkSetup(process.argv[2]==='quit')
