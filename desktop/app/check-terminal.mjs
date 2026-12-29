import {stripVTControlCharacters} from 'node:util'
import path from 'node:path'
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import stopTree from './process-tree.cjs'

// Only pre-built validation argv is allowed here. Never expose a shell or stdin.
const ptyProgram=String.raw`
import os,sys,subprocess,pty,signal
master,slave=pty.openpty()
p=subprocess.Popen(sys.argv[1:],stdin=subprocess.DEVNULL,stdout=slave,stderr=slave,start_new_session=True)
os.close(slave)
def end(*args):
 try: os.killpg(p.pid,signal.SIGKILL)
 except ProcessLookupError: pass
signal.signal(signal.SIGTERM,end)
signal.signal(signal.SIGALRM,end)
signal.alarm(19)
try:
 while True:
  try: data=os.read(master,4096)
  except OSError: break
  if not data: break
  os.write(1,data)
finally:
 os.close(master)
sys.exit(p.wait())
`
const helper=path.join(import.meta.dirname,'check-conpty.exe')
export async function streamCheck(bin,args,options,control,runtime={platform:process.platform,spawn}){
 control.signal.throwIfAborted()
 const linux=runtime.platform==='linux'&&fs.existsSync('/usr/bin/python3')&&args.includes('--test')
 const windows=runtime.platform==='win32'&&bin===process.execPath&&args[0]==='--permission'&&
  args.includes('--test')&&args.includes('--test-isolation=none')&&fs.existsSync(helper)
 const end=Date.now()+options.timeout
 if(windows){
  // Exit 125 is reserved for pre-launch fallback. Never repeat a started test.
  try{
   const result=await execute(helper,[bin,...args],{...options.env,SETTALK_CHECK_NODE:bin},'windows')
   if(result)return result
  }catch(e){
   if(e.syscall?.startsWith('spawn')!==true)throw e
  }
 }
 return linux?execute('/usr/bin/python3',['-I','-S','-c',ptyProgram,bin,...args],options.env,'linux'):execute(bin,args,options.env,'')
 async function execute(program,argv,env,pty){
  control.signal.throwIfAborted()
  const remaining=end-Date.now()
  if(remaining<=0)throw Error('검사 시간 초과')
  const proc=runtime.spawn(program,argv,{cwd:options.cwd,env,windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']})
  let size=0,overflow=false,timedOut=false
  const output={stdout:'',stderr:''}
  const stop=()=>{if(pty==='linux')proc.kill('SIGTERM');else stopTree(proc)}
  const timeout=setTimeout(()=>{timedOut=true;stop()},remaining)
  control.signal.addEventListener('abort',stop,{once:true})
  try{
   for(const channel of Object.keys(output)){
    let rest=''
    const push=line=>control.log(pty?'PTY':channel,stripVTControlCharacters(line).replaceAll(options.cwd,'<작업폴더>'))
    proc[channel].setEncoding('utf8')
    proc[channel].on('data',chunk=>{
     if((size+=Buffer.byteLength(chunk))>options.maxBuffer){overflow=true;stop();return}
     output[channel]+=chunk
     const lines=(rest+chunk).split(/\r?\n/);rest=lines.pop()
     for(const line of lines)push(line)
    })
    proc[channel].once('end',()=>{if(rest)push(rest)})
   }
   const code=await new Promise((ok,no)=>{proc.once('error',no);proc.once('close',ok)})
   control.signal.throwIfAborted()
   for(const channel of Object.keys(output))output[channel]=stripVTControlCharacters(output[channel])
   if(timedOut)throw Object.assign(Error('검사 시간 초과'),output)
   if(!overflow&&pty==='windows'&&code===125)return null
   if(overflow||code!==0)throw Object.assign(Error(overflow?'검사 출력 한도 초과':'검사 실패'),output)
   return {...output,terminal:pty||'pipe'}
  }finally{clearTimeout(timeout);control.signal.removeEventListener('abort',stop)}
 }
}

// The PC owner types directly into Windows Terminal. No HTTP endpoint accepts keystrokes.
export async function manualTerminal(cwd){
 if(process.platform!=='win32'||!process.env.LOCALAPPDATA)throw Error('Windows Terminal이 설치된 PC에서 열어 주세요.')
 const wt=path.join(process.env.LOCALAPPDATA,'Microsoft','WindowsApps','wt.exe')
 if(!fs.existsSync(wt)||/[;\r\n]/.test(cwd))throw Error('Windows Terminal과 작업 경로를 확인하세요.')
 await new Promise((resolve,reject)=>{
  const p=spawn(wt,['-w','new','new-tab','-d',cwd,path.join(process.env.SystemRoot,'System32','cmd.exe'),'/d'],{cwd,shell:false,stdio:'ignore'})
  p.once('error',reject);p.once('close',code=>code===0?resolve():reject(Error('터미널 실행 실패')))
 })
 return {opened:true}
}
