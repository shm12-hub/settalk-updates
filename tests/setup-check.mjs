import {checkSetup} from '../build-tools/windows/setup-check.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import http from 'node:http'
import {once} from 'node:events'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'setup-check-'))
const dir=path.join(home,'.settalk','personal-v3')
fs.mkdirSync(dir,{recursive:true})
const key='b'.repeat(64)
fs.writeFileSync(path.join(dir,'instance'),key)
let busy=false,confirmed=false,foreign=false,visits=0,quit=0
const server=http.createServer((req,res)=>{
 visits++
 if(req.url==='/office.html'){
  assert(!req.headers['x-office'])
  return res.end(foreign?'other':fs.readFileSync(new URL('../desktop/app/public/office.html',import.meta.url)))
 }
 assert(confirmed)
 assert.equal(req.headers['x-office'],key)
 if(req.url==='/local/update')return res.end(JSON.stringify({version:'4.9.0'}))
 if(req.url==='/api/state')return res.end(JSON.stringify({me:'me',log:[],job:{running:busy}}))
 assert.equal(req.url,'/local/quit')
 quit++
 res.end('{"ok":true}')
 server.close()
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const port=server.address().port,opts={port,home,verify:async()=>true}
try{
 assert.equal(await checkSetup(true,{...opts,verify:async()=>false}),11)
 assert.equal(visits,0)
 foreign=true;assert.equal(await checkSetup(true,opts),11)
 foreign=false;assert.equal(await checkSetup(false,opts),10)
 confirmed=true;busy=true;assert.equal(await checkSetup(true,opts),13)
 assert.equal(quit,0)
 busy=false;assert.equal(await checkSetup(true,opts),0)
 assert.equal(quit,1)
 assert.equal(await checkSetup(false,opts),0)
 console.log('PASS setup listener identity, confirmation, active work, graceful exit, free port')
}finally{server.close();fs.rmSync(home,{recursive:true,force:true})}
