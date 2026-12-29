import path from 'node:path'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import stopTree from './process-tree.cjs'
const script=`
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$icon=New-Object System.Windows.Forms.NotifyIcon
$icon.Icon=[System.Drawing.SystemIcons]::Application
$icon.Text='SetTalk'
$menu=New-Object System.Windows.Forms.ContextMenuStrip
foreach($entry in @('open|사옥 열기','report|7F 결재함','shift|출퇴근 전환','pause|예약 일시정지 / 재개','quit|완전히 종료')){
 $k,$title=$entry.Split('|')
 $item=$menu.Items.Add($title)
 $item.Tag=$k
 $item.add_Click({[Console]::WriteLine($this.Tag)})
}
$icon.ContextMenuStrip=$menu
$icon.Visible=$true
$icon.add_DoubleClick({[Console]::WriteLine('open')})
try{
 $reader=[System.IO.StreamReader]::new([Console]::OpenStandardInput())
 $task=$reader.ReadLineAsync()
 while($true){
  [System.Windows.Forms.Application]::DoEvents()
  if($task.IsCompleted){
   $value=$task.Result
   if(!$value -or $value -eq 'exit'){break}
   $icon.ShowBalloonTip(4000,'SetTalk','확인할 업무가 있습니다.',[System.Windows.Forms.ToolTipIcon]::Info)
   $task=$reader.ReadLineAsync()
  }
  Start-Sleep -Milliseconds 100
 }
}finally{$icon.Visible=$false;$icon.Dispose();$menu.Dispose()}
`
export function startTray(action){
 if(process.platform!=='win32')throw Error('Windows 전용 기능입니다.')
 const p=spawn(path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-STA','-EncodedCommand',Buffer.from(script,'utf16le').toString('base64')],{stdio:['pipe','pipe','ignore'],windowsHide:true})
 p.on('error',()=>{});p.stdin.on('error',()=>{})
 createInterface({input:p.stdout}).on('line',key=>{if(['open','report','shift','pause','quit'].includes(key))Promise.resolve().then(()=>action(key)).catch(()=>{})})
 return {notify(){if(p.stdin.writable)p.stdin.write('alert\n')},close(){
  if(p.stdin.writable)p.stdin.end('exit\n')
  const timer=setTimeout(()=>{if(p.exitCode===null)stopTree(p)},1500)
  timer.unref();p.once('close',()=>clearTimeout(timer))
 }}
}
