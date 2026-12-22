import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'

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
if($sc.TargetPath -eq $gui -and [IO.File]::Exists($gui)){exit 0}
if($sc.TargetPath -ne $node -or $sc.Arguments.Trim().Trim([char]34) -ne $boot){exit 3}
$src=$env:SETTALK_GUI_FILE
if(![IO.File]::Exists($gui)){[IO.File]::Copy($src,$gui,$false)}
if((Get-FileHash -LiteralPath $gui).Hash -ne (Get-FileHash -LiteralPath $src).Hash){exit 4}
$sc.TargetPath=$gui
$sc.Arguments=([char]34).ToString()+$node+[char]34
$sc.WorkingDirectory=$base
$sc.IconLocation=$gui+',0'
$sc.Save()
if($ws.CreateShortcut($link).TargetPath -ne $gui){exit 5}
`
export async function upgradeShortcut(home,{platform=process.platform,env=process.env,node=process.execPath,run=promisify(execFile)}={}){
 if(platform!=='win32'||!env.SETTALK_BASE||!env.LOCALAPPDATA||!env.SystemRoot)return
 const base=path.win32.normalize(env.SETTALK_BASE)
 const parent=path.win32.join(env.LOCALAPPDATA,'SetTalkPersonal')
 if(path.win32.basename(base).toLowerCase()!=='app'||path.win32.dirname(path.win32.dirname(base)).toLowerCase()!==parent.toLowerCase())return
 const marker=path.join(home,'gui-'+createHash('sha256').update(base).digest('hex').slice(0,16))
 if(fs.existsSync(marker))return 'ready'
 try{
  await run(path.win32.join(env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),
   ['-NoLogo','-NonInteractive','-NoProfile','-Command',migrateScript],
   {windowsHide:true,timeout:15000,env:{SystemRoot:env.SystemRoot,windir:env.SystemRoot,ProgramFiles:env.ProgramFiles,ProgramData:env.ProgramData,PATH:env.PATH||env.Path,TEMP:env.TEMP,TMP:env.TMP,USERPROFILE:env.USERPROFILE,APPDATA:env.APPDATA,LOCALAPPDATA:env.LOCALAPPDATA,SETTALK_INSTALL_APP:base,SETTALK_NODE_FILE:node,SETTALK_GUI_FILE:path.join(import.meta.dirname,'SetTalk.exe')}})
  fs.writeFileSync(marker,'1')
  return 'ready'
 }catch(e){return e.code===3?'custom':'failed'}
}
