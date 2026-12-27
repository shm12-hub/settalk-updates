const {spawnSync}=require('node:child_process')
const path=require('node:path')
module.exports=function stop(child){
 if(!child||child.exitCode!=null||child.signalCode||child.killed)return
 if(process.platform==='win32'&&Number.isInteger(child.pid)&&child.pid>0){
  const exe=path.join(process.env.SystemRoot||'C:\\Windows','System32','taskkill.exe')
  spawnSync(exe,['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:4000,stdio:'ignore'})
 }
 try{child.kill('SIGKILL')}catch{}
}
