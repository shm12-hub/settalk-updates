$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.IO.Compression.FileSystem
$work=$null
try {
 $src=$env:SETTALK_SETUP_SOURCE
 $env:SETTALK_SETUP_SOURCE=$null
 $node=Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
 if(!$node -or [int]((& $node.Source -p 'process.versions.node.split(String.fromCharCode(46))[0]')) -lt 24){
  if([Windows.Forms.MessageBox]::Show('셋톡 실행에 필요한 Node.js LTS를 설치할까요?','셋톡',4) -ne 'Yes'){exit}
  & winget.exe install --id OpenJS.NodeJS.LTS -e --source winget --disable-interactivity
  $env:PATH=$env:ProgramFiles+'\nodejs;'+$env:PATH
  $node=Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if(!$node -or [int]((& $node.Source -p 'process.versions.node.split(String.fromCharCode(46))[0]')) -lt 24){throw 'Node.js 24 이상을 설치한 후 셋톡을 다시 실행하세요.'}
 }
 $apps=Join-Path $env:LOCALAPPDATA 'SetTalkPersonal'
 $work=Join-Path $apps ([guid]::NewGuid().ToString())
 [IO.Directory]::CreateDirectory($work) | Out-Null
 $zip=Join-Path $work 'office.zip'
 $stream=[IO.File]::OpenRead($src)
 try {
  $stream.Position=$stream.Length-ARCHIVESIZE
  $out=[IO.File]::Create($zip)
  try { $stream.CopyTo($out) } finally { $out.Dispose() }
 } finally { $stream.Dispose() }
 if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne 'CHECKSUM'){throw '설치 파일이 손상됐어요. 다시 받아 주세요.'}
 $stage=Join-Path $work 'app'
 [IO.Compression.ZipFile]::ExtractToDirectory($zip,$stage)
 $dir=Join-Path $apps '3.0.0-beta3-HASHID'
 if(![IO.Directory]::Exists($dir)){[IO.Directory]::Move($stage,$dir)}
 Set-Location -LiteralPath $dir
 & $node.Source .\install.mjs
 if($LASTEXITCODE -eq 2){exit}
 if($LASTEXITCODE -eq 3){throw '직원이 작업 중이에요. 작업이 끝나면 다시 실행하세요.'}
 if($LASTEXITCODE -ne 0){throw '기존 개인용 셋톡에서 완전히 종료를 누르고 다시 실행하세요.'}
 $exe=Join-Path $dir 'SetTalk.exe'
 $ws=New-Object -ComObject WScript.Shell
 $lnk=$ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) '셋톡 개인용.lnk'))
 $lnk.TargetPath=$exe
 $lnk.WorkingDirectory=$dir
 $lnk.IconLocation=$exe+',0'
 $lnk.Save()
 Start-Process -FilePath $exe -WorkingDirectory $dir
} catch {
 [Windows.Forms.MessageBox]::Show($_.Exception.Message,'셋톡 설치 확인') | Out-Null
} finally {
 if($work -and [IO.Directory]::Exists($work)){[IO.Directory]::Delete($work,$true)}
}
