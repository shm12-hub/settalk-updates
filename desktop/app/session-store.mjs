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

// No plaintext fallback on Windows. Validate each sealed record before replacing a working seat.
export function seatStore(protect=process.platform==='win32'?dpapi:null){
 function write(file,row){
  const data=Buffer.from(JSON.stringify(row))
  let text=data
  if(protect){
   const sealed=protect(data,'Protect')
   if(!sealed.length||!protect(sealed,'Unprotect').equals(data))throw Error('직원 연결 보호 실패')
   text=JSON.stringify({dpapi:sealed.toString('base64')})
  }
  fs.writeFileSync(file+'.tmp',text,{mode:0o600,flush:true})
  fs.renameSync(file+'.tmp',file)
 }
 function read(file){
  const value=JSON.parse(fs.readFileSync(file,'utf8'))
  if(value.dpapi){
   if(!protect)throw Error('기존 Windows 계정에서 연결하세요.')
   return JSON.parse(protect(Buffer.from(value.dpapi,'base64'),'Unprotect').toString('utf8'))
  }
  if(protect&&value.ticket&&path.basename(file)===value.id+'.json')write(file,value)
  return value
 }
 return {read,write}
}

export function secureProfile(dir){
 if(process.platform!=='win32')return
 fs.mkdirSync(dir,{recursive:true})
 if(fs.lstatSync(dir).isSymbolicLink())throw Error('프로필 경로를 확인하세요.')
 const script=`
 $ErrorActionPreference='Stop'
 $path=$env:SETTALK_PROFILE
 $sections=[Security.AccessControl.AccessControlSections] 'Access, Owner'
 $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
 $system=[Security.Principal.SecurityIdentifier]::new('S-1-5-18')
 function Test-ProfileAccess($acl){
  if ($acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { exit 21 }
  if (!$acl.AreAccessRulesProtected) { return $false }
  $rules=@($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))
  if ($rules.Count -ne 2) { return $false }
  $seen=@{}
  foreach($rule in $rules){
   if ($rule.IsInherited -or $rule.AccessControlType -ne 'Allow' -or
       $rule.FileSystemRights -ne [Security.AccessControl.FileSystemRights]::FullControl -or
       [int]$rule.InheritanceFlags -ne 3 -or [int]$rule.PropagationFlags -ne 0) { return $false }
   $seen[$rule.IdentityReference.Value]=$true
  }
  return ($seen.ContainsKey($sid.Value) -and $seen.ContainsKey($system.Value))
 }
 try { $acl=[IO.Directory]::GetAccessControl($path,$sections); $ready=Test-ProfileAccess $acl } catch { [Console]::Error.WriteLine(($_.Exception.GetType().Name + '-' + $_.InvocationInfo.ScriptLineNumber)); exit 22 }
 if ($ready) { exit 0 }
 try {
  $acl.SetAccessRuleProtection($true,$false)
  foreach($id in @($sid,$system)){
   $acl.SetAccessRule([Security.AccessControl.FileSystemAccessRule]::new($id,'FullControl','ContainerInherit, ObjectInherit','None','Allow'))
  }
  [IO.Directory]::SetAccessControl($path,$acl)
 } catch { [Console]::Error.WriteLine(($_.Exception.GetType().Name + '-' + $_.InvocationInfo.ScriptLineNumber)); exit 23 }
 try { if (!(Test-ProfileAccess ([IO.Directory]::GetAccessControl($path,$sections)))) { exit 24 } } catch { [Console]::Error.WriteLine(($_.Exception.GetType().Name + '-' + $_.InvocationInfo.ScriptLineNumber)); exit 24 }
 exit 0`
 const r=spawnSync(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
  ['-NoProfile','-NonInteractive','-Command',script],{env:{...process.env,SETTALK_PROFILE:dir},windowsHide:true,timeout:60000,stdio:['ignore','ignore','pipe'],encoding:'utf8'})
 if(r.status===0&&!r.error)return
 const code=r.error?.code||r.status||'UNKNOWN'
 const message=({21:'프로필 소유자가 현재 계정과 다릅니다.',22:'프로필 권한을 읽지 못했습니다.',23:'프로필 권한을 저장하지 못했습니다.',24:'저장 후 프로필 권한을 확인하지 못했습니다.',ETIMEDOUT:'Windows 권한 확인이 60초를 넘었습니다.',ENOENT:'Windows PowerShell을 찾지 못했습니다.',EACCES:'PowerShell 실행 권한이 없습니다.'})[code]
 const detail=r.stderr?.trim()||''
 throw Error('[PROFILE-'+code+(/^[A-Za-z]+Exception-\d+$/.test(detail)?' '+detail:'')+'] '+(message||'Windows 권한 확인 도구 실행 실패'))
}

export function bridgeVault(file,protect=dpapi){
 return {
  save(value){
   const raw=Buffer.from(JSON.stringify(value))
   const encrypted=protect(raw,'Protect')
   if(!encrypted.length||encrypted.equals(raw)||!protect(encrypted,'Unprotect').equals(raw))throw Error('Windows 암호화 오류')
   fs.writeFileSync(file+'.tmp',encrypted,{flag:'wx',mode:0o600,flush:true})
   fs.renameSync(file+'.tmp',file)
  },
  load(){return fs.existsSync(file)?JSON.parse(protect(fs.readFileSync(file),'Unprotect').toString()):null},
  remove(){fs.rmSync(file,{force:true})}
 }
}
