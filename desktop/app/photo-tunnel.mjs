import stopTree from './process-tree.cjs'
import fs from 'node:fs'
import path from 'node:path'
import {spawn,execFile} from 'node:child_process'
import {promisify} from 'node:util'
const run=promisify(execFile)
async function executable(){
 const paths=[path.join(process.env.ProgramFiles||'C:\\Program Files','cloudflared','cloudflared.exe'),path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','cloudflared','cloudflared.exe'),path.join(process.env.LOCALAPPDATA||'', 'Microsoft','WinGet','Links','cloudflared.exe')]
 try{const r=await run('where.exe',['cloudflared.exe'],{windowsHide:true,timeout:5000});paths.unshift(...r.stdout.trim().split(/\r?\n/))}catch{}
 return paths.find(p=>fs.existsSync(p))
}
export async function photoTunnel(port,onExit){
 if(process.platform!=='win32')throw Error('PC 직접 사진 연결은 Windows 셋톡에서 실행하세요.')
 let exe=await executable()
 if(!exe){
  try{await run('winget.exe',['install','--exact','--id','Cloudflare.cloudflared','--silent','--disable-interactivity','--accept-package-agreements','--accept-source-agreements'],{windowsHide:true,timeout:180000})}
  catch{throw Error('Cloudflare cloudflared 설치를 완료하지 못했어요. PC 연결 화면에서 다시 시도하세요.')}
  exe=await executable()
 }
 if(!exe)throw Error('cloudflared 설치 경로를 확인하세요.')
 const child=spawn(exe,['tunnel','--no-autoupdate','--url','http://127.0.0.1:'+port],{windowsHide:true,stdio:['ignore','pipe','pipe']})
 const stop=()=>stopTree(child)
 process.once('exit',stop)
 child.once('exit',()=>process.removeListener('exit',stop))
 return new Promise((resolve,reject)=>{
  let settled=false,buffer=''
  const timeout=setTimeout(()=>{if(!settled){settled=true;stopTree(child);reject(Error('PC 외부 접속을 준비하지 못했어요. 인터넷 연결 후 다시 시도하세요.'))}},30000)
  const read=data=>{
   buffer=(buffer+data.toString()).slice(-8192)
   const match=buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
   if(match&&!settled){settled=true;clearTimeout(timeout);resolve({origin:match[0],close:()=>stopTree(child)})}
  }
  child.stdout.on('data',read);child.stderr.on('data',read)
  child.on('error',()=>{if(!settled){settled=true;clearTimeout(timeout);reject(Error('PC 접속 통로를 실행하지 못했어요.'))}})
  child.on('exit',()=>{clearTimeout(timeout);if(!settled){settled=true;reject(Error('PC 접속 통로가 종료됐어요.'))}else onExit()})
 })
}
