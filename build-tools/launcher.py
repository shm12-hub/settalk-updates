from pathlib import Path
import os,shutil,subprocess
from validate_pe import link,checksum,check
root=Path(__file__).resolve().parent
out=root/'out'/'launcher'
out.mkdir(parents=True,exist_ok=True)
for f in ['resource.o','resource.bin','solo.a','kernel32.a','user32.a','launcher.c']:
 shutil.copy(root/'windows'/f,out/f)
os.chdir(out)
# Generate the one additional kernel32 import using GNU PE ld. Only the import library is linked.
flags='gcc -Os -mabi=ms -fshort-wchar -fno-asynchronous-unwind-tables -fno-stack-protector -fno-ident -ffreestanding -c'.split()
Path('imports.def').write_text('LIBRARY KERNEL32.dll\nEXPORTS\nGetCommandLineW\n')
subprocess.run(flags+['-x','c','-','-o','imports.o'],input=b'void GetCommandLineW(void){}',check=True)
subprocess.run('ld -mi386pep --dll --no-insert-timestamp --out-implib imports.a -o imports.dll imports.def imports.o'.split(),check=True)
subprocess.run(flags+['launcher.c','-o','launcher.o'],check=True)
target=root.parent/'desktop'/'app'/'SetTalk.exe'
link(['--no-insert-timestamp','launcher.o','resource.o','solo.a','kernel32.a','imports.a','user32.a'],str(target))
checksum(target)
check(target.read_bytes())
info=subprocess.check_output(['objdump','-p',target],text=True)
assert 'Windows GUI' in info and all(f in info for f in ['GetCommandLineW','CreateProcessW','WaitForSingleObject','MessageBoxW'])
