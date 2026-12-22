import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {upgradeShortcut} from '../desktop/app/launcher.mjs'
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
 const options={platform:'win32',env,node:String.raw`C:\Program Files\nodejs\node.exe`,run:async(file,args,o)=>{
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
 assert.equal(calls,3)
 console.log('PASS Windows GUI subsystem, shortcut migration simulation, custom path, retry and repeat launch')
}finally{fs.rmSync(home,{recursive:true,force:true})}
