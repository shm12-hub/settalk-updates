from pathlib import Path as P
import zipfile, subprocess, os, json,hashlib,shutil
from validate_pe import link,check,checksum
p=P('build-tools/out/setup463');p.mkdir(exist_ok=True,parents=True)
for f in ['resource.o','resource.bin','solo.a','kernel32.a','user32.a','install-stub.c']:shutil.copy('build-tools/windows/'+f,p/f)
with zipfile.ZipFile(p/'base.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for f in sorted(P('desktop').rglob('*')):
  if f.is_file():
   assert f.suffix not in ['.log','.sqlite','.env'] and f.name!='release.pem'
   z.write(f,f.relative_to('desktop'))
data=(p/'base.zip').read_bytes()
digest=hashlib.sha256(data).hexdigest()
s=P('build-tools/windows/easy.ps1').read_text().split(" $dir=Join-Path $apps")[0]+r"""
 $check=New-Object System.Net.Sockets.TcpClient
 try {$check.Connect('127.0.0.1',39178)} catch {}
 if($check.Connected){$check.Close();throw '먼저 셋톡을 완전히 종료한 뒤 다시 실행하세요.'}
 $check.Close()
 $dir=Join-Path $apps ('4.8.8-'+[guid]::NewGuid().ToString())
 [IO.Directory]::Move($stage,$dir)
 $gui=Join-Path $dir 'app\SetTalk.exe'
 if(![IO.File]::Exists($gui)){throw '셋톡 실행 파일이 없습니다.'}
 $ws=New-Object -ComObject WScript.Shell
 $lnk=$ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) '셋톡 자동 업데이트.lnk'))
 $lnk.TargetPath=$gui
 $lnk.IconLocation=$gui+',0'
 $lnk.WorkingDirectory=$dir
 $lnk.Arguments=([char]34).ToString()+$node.Source+[char]34
 $lnk.Description='셋톡 개인용 자동 업데이트'
 $lnk.Save()
 Start-Process -FilePath $gui -ArgumentList $lnk.Arguments -WorkingDirectory $dir
} catch {
 [Windows.Forms.MessageBox]::Show($_.Exception.Message,'셋톡 설치 확인') | Out-Null
} finally {
 if($work -and [IO.Directory]::Exists($work)){[IO.Directory]::Delete($work,$true)}
}
"""
s=s.replace('ARCHIVESIZE',str(len(data))).replace('CHECKSUM',digest)
body=''
for l in s.splitlines():
 l=l.strip()
 if not l:continue
 if body:body+=(' ' if body.endswith('{') or l.startswith('}') else '; ')
 body+=l
assert '"' not in body and len(body)<9000
(p/'install.ps1').write_text(body)
(p/'easy-command.h').write_text('static const W args[]=L'+json.dumps(' -NoLogo -NoProfile -Command "'+body+'"',ensure_ascii=False)+';\n')
os.chdir(p)
subprocess.run('gcc -Os -mabi=ms -fshort-wchar -fno-asynchronous-unwind-tables -fno-stack-protector -fno-ident -ffreestanding -c install-stub.c -o setup.o',shell=True,check=True)
link(['setup.o','resource.o','solo.a','kernel32.a','user32.a'],'setupstub.exe')
os.chdir('../../..')
exe=P('build-tools/out/SetTalk-AutoUpdate-4.8.8-x64.exe');exe.parent.mkdir(exist_ok=True,parents=True)
exe.write_bytes((p/'setupstub.exe').read_bytes()+data)
checksum(exe)
check(exe.read_bytes())
with zipfile.ZipFile(exe) as z:
 assert z.testzip()==None
 assert digest.encode('utf-16le') in exe.read_bytes()
 assert hashlib.sha256(exe.read_bytes()[-len(data):]).hexdigest()==digest
 for n in z.namelist():assert z.read(n)==(P('desktop')/n).read_bytes()
 print(exe.stat().st_size,len(z.namelist()),'validated')
