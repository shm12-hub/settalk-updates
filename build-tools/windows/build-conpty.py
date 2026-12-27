"""Rebuild the packaged x64 helper with GNU binutils on Linux."""
from pathlib import Path
from tempfile import TemporaryDirectory
from subprocess import run, check_output
root=Path(__file__).resolve().parents[2]
target=root/'desktop/app/check-conpty.exe'
with TemporaryDirectory() as tmp:
    def build(*args):
        run(args,cwd=tmp,check=True)
    build('gcc','-Wall','-Werror','-Os','-mabi=ms','-fshort-wchar','-ffreestanding','-fno-asynchronous-unwind-tables','-fno-stack-protector','-fno-ident','-c',root/'build-tools/windows/conpty.c','-o','main.o')
    names=check_output(['nm','-u','main.o'],cwd=tmp,text=True).splitlines()
    names=[line.split()[-1] for line in names]
    Path(tmp,'imports.def').write_text('LIBRARY kernel32.dll\nEXPORTS\n'+'\n'.join(names)+'\n')
    Path(tmp,'exports.s').write_text(''.join(f'.global {n}\n{n}: ret\n' for n in names))
    build('as','--64','exports.s','-o','exports.o')
    build('ld','-mi386pep','--out-implib','imports.a','-shared','imports.def','exports.o','-o','dummy.dll')
    build('ld','-mi386pep','--no-insert-timestamp','--subsystem','console','--image-base','0x400000','--enable-reloc-section','-e','start','-s','main.o','imports.a','-o','helper.exe')
    report=check_output(['objdump','-p','helper.exe'],cwd=tmp,text=True)
    assert 'DLL Name: kernel32.dll' in report and all(n in report for n in names)
    target.write_bytes(Path(tmp,'helper.exe').read_bytes())
