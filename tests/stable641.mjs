import {create,storage} from '../desktop/app/server.mjs'
import {checkContext} from '../desktop/app/project.mjs'
import {execFileSync} from 'node:child_process'
import {once} from 'node:events'
import net from 'node:net'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-641-'))
const busy=net.createServer()
try{
 busy.listen(0,'127.0.0.1');await once(busy,'listening')
 const home=path.join(dir,'state')
 const main=storage(home),dev=storage(path.join(home,'dev'),'settalk-development')
 const s=create(main,'fake',()=>{},dev)
 s.listen(busy.address().port,'127.0.0.1')
 assert.equal((await once(s,'error'))[0].code,'EADDRINUSE')
 main.close();dev.close()
 assert(!fs.existsSync(path.join(home,'orchestration.sqlite-shm')))
 fs.rmSync(home,{recursive:true,maxRetries:3})
 console.log('PASS occupied port closes attached desk before cleanup')
 const git=(...args)=>execFileSync('git',args,{cwd:dir})
 git('init','-q')
 for(const name of ['a.js','package.json','tsconfig.json','eslint.config.js','.env','secret.js'])fs.writeFileSync(path.join(dir,name),'{}')
 git('add','.')
 const ctx=await checkContext(fs.realpathSync(dir),{'a.js':'new'})
 assert.deepEqual(Object.keys(ctx).sort(),['a.js','eslint.config.js','package.json','tsconfig.json'])
 assert.equal(ctx['a.js'],'new');assert.equal(fs.readFileSync(path.join(dir,'a.js'),'utf8'),'{}')
 console.log('PASS tracked Docker context, exclusions, overlay and untouched source')
}finally{busy.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:4})}
