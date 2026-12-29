import fs from 'node:fs'
import path from 'node:path'
import {randomUUID} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {streamCheck} from './check-terminal.mjs'

const exec=promisify(execFile)
const commands={
 npm:['npm','test'],build:['npm','run','build'],vitest:['vitest','run'],pytest:['pytest','-q'],
 types:['tsc','--noEmit'],lint:['eslint','.']
}
export function runnerName(name){
 if(!name)return ''
 if(typeof name!=='string'||!Object.hasOwn(commands,name))throw Error('지원하지 않는 검사입니다.')
 return commands[name].join(' ')
}
// Only approved snapshots enter a disposable, offline container. No install or shell on the host.
export async function isolatedCheck(name,cwd,control,execute=streamCheck,cleanup=exec,dependencyRoot=null){
 const label=runnerName(name)
 if(!label||cwd.includes(','))throw Error('검사 경로를 확인하세요.')
 await control.command('오프라인 Docker · '+label)
 control.signal.throwIfAborted()
 const id='settalk-check-'+randomUUID()
 const args=['run','--name',id,'--rm','--pull=never','--network=none','--read-only','--cap-drop=ALL',
  '--security-opt=no-new-privileges','--pids-limit=96','--memory=512m','--cpus=1','--user=65534:65534',
  '--tmpfs','/tmp:rw,size=192m','--mount','type=bind,source='+cwd+',target=/source,readonly',
  '--env','HOME=/tmp','--workdir','/tmp','--entrypoint','/bin/sh','settalk-checks:local',
  '-c','mkdir project && cp -R /source/. project/ && cd project && exec "$@"','check',...commands[name]]
 if(dependencyRoot){
  const deps=path.join(dependencyRoot,'node_modules')
  if(deps.includes(',')||!fs.lstatSync(deps).isDirectory()||fs.realpathSync(deps)!==deps)throw Error('의존성 경로 오류')
  const walk=dir=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){
   const p=path.join(dir,e.name)
   if(e.isSymbolicLink()){
    const link=fs.readlinkSync(p)
    if(path.isAbsolute(link)||!fs.realpathSync(p).startsWith(deps+path.sep))throw Error('외부 의존성 링크 차단')
   }else if(e.isDirectory())walk(p)
  }}
  walk(deps)
  args.splice(args.indexOf('--env'),0,'--mount','type=bind,source='+deps+',target=/deps,readonly')
  args[args.indexOf('-c')+1]='mkdir project && cp -R /source/. project/ && cd project && ln -s /deps node_modules && exec "$@"'
 }
 const env={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,HOME:process.env.HOME,USERPROFILE:process.env.USERPROFILE}
 try{
  const result=await execute('docker',args,{cwd,env,timeout:90000,maxBuffer:256000},control)
  return label+' 통과\n'+result.stdout.slice(-1200)
 }finally{
  await cleanup('docker',['rm','-f',id],{cwd,env,timeout:5000,windowsHide:true}).catch(()=>{})
 }
}
