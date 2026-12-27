from pathlib import Path as P
import zipfile, subprocess, os, json,hashlib,shutil
from validate_pe import link,check,checksum
p=P('build-tools/out/setup463');p.mkdir(exist_ok=True,parents=True)
for f in ['resource.o','resource.bin','solo.a','kernel32.a','user32.a','install-stub.c']:shutil.copy('build-tools/windows/'+f,p/f)
with zipfile.ZipFile(p/'base.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 z.write('build-tools/windows/setup-check.mjs','setup-check.mjs')
 for f in sorted(P('desktop').rglob('*')):
  if f.is_file():
   assert f.suffix not in ['.log','.sqlite','.env'] and f.name!='release.pem'
   z.write(f,f.relative_to('desktop'))
data=(p/'base.zip').read_bytes()
digest=hashlib.sha256(data).hexdigest()
version=json.loads(P('desktop/app/package.json').read_text())['version']
assert len(version.split('.'))==3 and all(x.isdigit() for x in version.split('.'))
s=P('build-tools/windows/easy.ps1').read_text()+r"""
 $helper=Join-Path $stage 'setup-check.mjs'
 & $node.Source $helper probe
 $result=$LASTEXITCODE
 if($result -eq 10){
  if([Windows.Forms.MessageBox]::Show('셋톡이 백그라운드에서 실행 중입니다. 작성 중인 내용을 저장해 주세요. 직원과 자동 업무가 잠시 중단될 수 있어요. 셋톡을 종료하고 설치를 계속할까요?','셋톡 업데이트',4,32,256) -ne 'Yes'){exit}
  & $node.Source $helper quit
  $result=$LASTEXITCODE
 }
 if($result -eq 11){throw '39178번 포트를 사용하는 프로그램이 셋톡인지 확인하지 못했어요. 다른 프로그램은 종료하지 않았어요. PC를 다시 시작한 후 셋톡을 열기 전에 설치해 주세요.'}
 if($result -eq 13){throw '직원 업무 또는 업데이트 확인이 진행 중이에요. 완료 후 다시 설치해 주세요.'}
 if($result -ne 0){throw '기존 셋톡의 종료를 확인하지 못했어요. 바탕화면 셋톡 자동 업데이트를 열고 더보기에서 셋톡 완전히 종료를 누른 후 다시 설치해 주세요.'}
 [IO.File]::Delete($helper)
 $dir=Join-Path $apps ('APPVERSION-'+[guid]::NewGuid().ToString())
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
s=s.replace('APPVERSION',version).replace('ARCHIVESIZE',str(len(data))).replace('CHECKSUM',digest)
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
exe=P(f'build-tools/out/SetTalk-AutoUpdate-{version}-x64.exe');exe.parent.mkdir(exist_ok=True,parents=True)
exe.write_bytes((p/'setupstub.exe').read_bytes()+data)
checksum(exe)
check(exe.read_bytes())
with zipfile.ZipFile(exe) as z:
 assert z.testzip()==None
 assert digest.encode('utf-16le') in exe.read_bytes()
 assert hashlib.sha256(exe.read_bytes()[-len(data):]).hexdigest()==digest
 for n in z.namelist():assert z.read(n)==(P('build-tools/windows' if n=='setup-check.mjs' else 'desktop')/n).read_bytes()
 print(exe.stat().st_size,len(z.namelist()),'validated')
