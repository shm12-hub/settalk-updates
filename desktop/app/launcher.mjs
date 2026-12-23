import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomUUID} from 'node:crypto'

// Only migrate our own installed shortcut. Never target a disposable updates/pkg-* directory.
export const migrateScript=String.raw`
$ErrorActionPreference='Stop'
$link=Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) '셋톡 자동 업데이트.lnk'
if(!(Test-Path -LiteralPath $link -PathType Leaf)){exit 3}
$ws=New-Object -ComObject WScript.Shell
$sc=$ws.CreateShortcut($link)
$base=$env:SETTALK_INSTALL_APP
$node=$env:SETTALK_NODE_FILE
$boot=Join-Path $base 'boot.mjs'
$gui=Join-Path $base 'SetTalk.exe'
$arg=$sc.Arguments.Trim().Trim([char]34)
if($sc.TargetPath -ne $gui -and ($sc.TargetPath -ne $node -or $arg -ne $boot)){exit 3}
$src=$env:SETTALK_GUI_FILE
if(![IO.File]::Exists($gui)){[IO.File]::Copy($src,$gui,$false)}
if((Get-FileHash -LiteralPath $gui).Hash -ne (Get-FileHash -LiteralPath $src).Hash){exit 4}
if($sc.TargetPath -eq $gui -and $arg -eq $node){exit 0}
$sc.TargetPath=$gui
$sc.Arguments=([char]34).ToString()+$node+[char]34
$sc.WorkingDirectory=$base
$sc.IconLocation=$gui+',0'
$sc.Save()
$check=$ws.CreateShortcut($link)
if($check.TargetPath -ne $gui -or $check.Arguments.Trim().Trim([char]34) -ne $node){exit 5}
`
// Auto-updates run from a signed stage, but SetTalk.exe starts the original installed boot file.
const previousBoot='38cb1ec3a090fac62776258c59dc4ddd1b8e38a95d79b1d9cb88809f9dbe7bd0'
const hash=b=>createHash('sha256').update(b).digest('hex')
const original='21ab9cc113f221122ddf8d7e7f7b2ba27b897c1b8ecee5dd16e1641cb31c9ed5'
const known=new Set([original,
 'e7808fa90385264228be3275fb006833dba80d7c32399a81512a634706650431',
 '96cbaa601c8af53943d66e38b13a9c02e790566f693ea57b64c479130c4637d5',
 'a991e6117ab0b93437e6e6143292cd847a3d75eabb2f9807c7ac29b7d4922a55'])
const options="cwd,windowsHide:true,stdio:process.platform==='win32'&&!process.stdout.isTTY?'ignore':'inherit'"
export function repairBoot(base){
 const file=path.join(base,'boot.mjs')
 if(!fs.lstatSync(file).isFile())return 'custom'
 const source=fs.readFileSync(file,'utf8'),digest=hash(source)
 if(source.includes(options)&&digest!==previousBoot)return 'ready'
 if(digest!==previousBoot&&!known.has(digest))return 'custom'
 let fixed=source.replace(/cwd,(windowsHide:true,)?stdio:'inherit'/,options)
 if(!fixed.includes(options))throw Error('시작 코드 확인 실패')
 // Deltas always need the original 4.0.3 bytes, even on installs predating baseline/.
 const baseline=path.join(base,'..','baseline','boot.mjs')
 if(digest===original&&!fs.existsSync(baseline)){
  fs.mkdirSync(path.dirname(baseline),{recursive:true})
  fs.copyFileSync(file,baseline,fs.constants.COPYFILE_EXCL)
 }
 if(hash(fs.readFileSync(baseline))!==original)throw Error('기본 설치 파일 확인 실패')
 if(hash(fixed)===previousBoot)fixed=fs.readFileSync(path.join(import.meta.dirname,'boot.mjs'),'utf8')
 const backup=file+'.before-487'
 if(!fs.existsSync(backup))fs.copyFileSync(file,backup,fs.constants.COPYFILE_EXCL)
 if(hash(fs.readFileSync(backup))!==digest)throw Error('시작 코드 백업 실패')
 const tmp=file+'.'+randomUUID()+'.tmp'
 try{
  fs.writeFileSync(tmp,fixed,{flag:'wx',flush:true})
  if(hash(fs.readFileSync(file))!==digest)throw Error('시작 코드 변경 감지')
  fs.renameSync(tmp,file)
 }finally{fs.rmSync(tmp,{force:true})}
 return 'repaired'
}
export async function upgradeShortcut(home,{platform=process.platform,env=process.env,node=process.execPath,repair=repairBoot,run=promisify(execFile)}={}){
 if(platform!=='win32'||!env.SETTALK_BASE||!env.LOCALAPPDATA||!env.SystemRoot)return
 const base=path.win32.normalize(env.SETTALK_BASE)
 const parent=path.win32.join(env.LOCALAPPDATA,'SetTalkPersonal')
 if(path.win32.basename(base).toLowerCase()!=='app'||path.win32.dirname(path.win32.dirname(base)).toLowerCase()!==parent.toLowerCase())return
 try{
  const status=repair(base)
  if(status==='custom')return 'custom'
  await run(path.win32.join(env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
   ['-NoLogo','-NonInteractive','-NoProfile','-Command',migrateScript],
   {windowsHide:true,timeout:15000,env:{SystemRoot:env.SystemRoot,windir:env.SystemRoot,ProgramFiles:env.ProgramFiles,ProgramData:env.ProgramData,PATH:env.PATH||env.Path,TEMP:env.TEMP,TMP:env.TMP,USERPROFILE:env.USERPROFILE,APPDATA:env.APPDATA,LOCALAPPDATA:env.LOCALAPPDATA,SETTALK_INSTALL_APP:base,SETTALK_NODE_FILE:node,SETTALK_GUI_FILE:path.join(import.meta.dirname,'SetTalk.exe')}})
  return status
 }catch(e){return e.code===3?'custom':'failed'}
}
