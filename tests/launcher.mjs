import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {repairBoot,upgradeShortcut} from '../desktop/app/launcher.mjs'
const binary=fs.readFileSync(new URL('../desktop/app/SetTalk.exe',import.meta.url))
const pe=binary.readUInt32LE(60)
assert.equal(binary.readUInt16LE(pe+4),0x8664)
assert.equal(binary.readUInt16LE(pe+24+68),2)
assert(binary.includes(Buffer.from('CreateProcessW')))
const home=fs.mkdtempSync(path.join(os.tmpdir(),'shortcut-'))
try{
 const root=String.raw`C:\Users\한 글\AppData\Local`
 const base=path.win32.join(root,'SetTalkPersonal','4.6.3-guid','app')
 const env={SystemRoot:'C:\\Windows',LOCALAPPDATA:root,SETTALK_BASE:base,SETTALK_RETURN:'never-copy'}
 let calls=0
 const options={repair:()=>'ready',platform:'win32',env,node:String.raw`C:\Program Files\nodejs\node.exe`,run:async(file,args,o)=>{
  calls++
  assert(o.windowsHide&&args.includes('-NonInteractive'))
  assert.equal(o.env.SETTALK_INSTALL_APP,base)
  assert(!o.env.SETTALK_RETURN)
  assert(!args.join('').includes(root))
  assert(args.at(-1).includes('$sc.TargetPath -ne $node'))
  if(calls<3)throw Object.assign(new Error(),{code:calls===1?3:4})
 }}
 assert.equal(await upgradeShortcut(home,{...options,env:{...env,SETTALK_BASE:'D:\\test\\app'}}),undefined)
 assert.equal(await upgradeShortcut(home,options),'custom')
 assert.equal(await upgradeShortcut(home,options),'failed')
 assert.equal(await upgradeShortcut(home,options),'ready')
 assert.equal(await upgradeShortcut(home,options),'ready')
 assert.equal(calls,4)
 const install=path.join(home,'app')
 fs.mkdirSync(install)
 const file=path.join(install,'boot.mjs')
 const stock=fs.readFileSync(new URL('./boot486.fixture',import.meta.url),'utf8')
 const old=stock.replace("windowsHide:true,stdio:process.platform==='win32'&&!process.stdout.isTTY?'ignore':'inherit'","stdio:'inherit'")
 fs.writeFileSync(file,old)
 fs.mkdirSync(path.join(home,'baseline'))
 fs.copyFileSync(new URL('../desktop/baseline/boot.mjs',import.meta.url),path.join(home,'baseline','boot.mjs'))
 assert.equal(repairBoot(install),'repaired')
 assert.equal(fs.readFileSync(file,'utf8'),fs.readFileSync(new URL('../desktop/app/boot.mjs',import.meta.url),'utf8'))
 assert.equal(fs.readFileSync(file+'.before-487','utf8'),old)
 assert.equal(repairBoot(install),'ready')
 fs.writeFileSync(file,'// custom')
 assert.equal(repairBoot(install),'custom')
 assert.equal(fs.readFileSync(file,'utf8'),'// custom')
 console.log('PASS legacy console launch repair, backup, repeat run and custom boot protection')
 console.log('PASS Windows GUI subsystem, shortcut migration simulation, custom path, retry and repeat launch')
}finally{fs.rmSync(home,{recursive:true,force:true})}
