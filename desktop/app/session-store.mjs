import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'

// The static script receives data on stdin only. Never echo provider errors or tokens.
function dpapi(input,operation){
 const failure='Windows 로그인 보호를 사용할 수 없어요. 동기화 설정을 확인하세요.'
 if(process.platform!=='win32')throw Error(failure)
 const exe=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
 const script=[
  "$ErrorActionPreference='Stop'",
  'Add-Type -AssemblyName System.Security',
  '$data=[Convert]::FromBase64String([Console]::In.ReadToEnd())',
  '$result=[System.Security.Cryptography.ProtectedData]::'+operation+'($data,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser)',
  '[Console]::Out.Write([Convert]::ToBase64String($result))'
 ].join(';')
 const r=spawnSync(exe,['-NoProfile','-NonInteractive','-NoLogo','-Command',script],
  {windowsHide:true,input:input.toString('base64'),timeout:12000,encoding:'utf8'})
 if(r.status!==0||!r.stdout||!/^[A-Za-z0-9+/]+={0,2}$/.test(r.stdout))throw Error(failure)
 return Buffer.from(r.stdout,'base64')
}
function validate(s){
 if(!s||!['access','refresh','owner','device'].every(k=>typeof s[k]==='string'&&s[k])||!Number.isFinite(s.expires))throw Error('로그인 정보를 다시 확인하세요.')
 return {access:s.access,refresh:s.refresh,owner:s.owner,device:s.device,expires:s.expires,...(/^[a-f0-9-]{36}$/.test(s.mobileGrant)?{mobileGrant:s.mobileGrant}:{}),...(s.reports===true?{reports:true}:{})}
}
export function sessionStore(home,protect=dpapi){
 const file=path.join(home,'sync.json'),tmp=file+'.tmp'
 const remove=p=>fs.rmSync(p,{force:true})
 function write(data){
  const bytes=Buffer.from(JSON.stringify(validate(data)))
  const sealed=protect(bytes,'Protect')
  if(!sealed?.length||!protect(sealed,'Unprotect').equals(bytes))throw Error('로그인 정보 보호 확인 실패')
  try{
   fs.writeFileSync(tmp,JSON.stringify({format:'dpapi-user-v1',sealed:sealed.toString('base64')}),{flag:'wx',mode:0o600,flush:true})
   fs.renameSync(tmp,file)
  }finally{remove(tmp)}
 }
 function read(){
  remove(tmp)
  if(!fs.existsSync(file))return null
  const raw=JSON.parse(fs.readFileSync(file,'utf8'))
  if(raw.format==='dpapi-user-v1')return validate(JSON.parse(protect(Buffer.from(raw.sealed,'base64'),'Unprotect').toString()))
  if(raw.format!==undefined)throw Error('지원하지 않는 저장 형식')
  const old=validate(raw)
  write(old)
  return old
 }
 return {read,write,clear(){remove(tmp);remove(file)}}
}
