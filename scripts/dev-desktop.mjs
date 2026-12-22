import './materialize-assets.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const developmentHome=path.join(root,'.local','desktop-home')
const data=path.join(developmentHome,'.settalk','personal-v3')
fs.mkdirSync(data,{recursive:true})
fs.writeFileSync(path.join(data,'auto-off'),'1')
const child=spawn(process.execPath,['server.mjs'],{
 cwd:path.join(root,'desktop','app'),stdio:'inherit',
 env:{...process.env,HOME:developmentHome,USERPROFILE:developmentHome}
})
child.on('error',error=>{console.error(error.message);process.exitCode=1})
child.on('exit',code=>{process.exitCode=code??1})
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal))
