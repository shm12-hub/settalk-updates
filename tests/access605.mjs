import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
import {launchCodes} from '../desktop/app/launch-access.mjs'
import {seatStore,secureProfile} from '../desktop/app/session-store.mjs'
let now=1
const keys=launchCodes(()=>now),first=keys.issue(),second=keys.issue()
assert(keys.take(first));assert(!keys.take(first));now+=10000;assert(!keys.take(second))
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'seat-check-'))
try{
 secureProfile(dir)
 secureProfile(dir)
 const f=path.join(dir,'demo.json'),row={id:'demo',ticket:'fixture-secret'}
 const store=process.platform==='win32'?seatStore():seatStore(b=>Buffer.from(b).reverse())
 fs.writeFileSync(f,JSON.stringify(row))
 assert.deepEqual(store.read(f),row);assert(!fs.readFileSync(f,'utf8').includes(row.ticket))
 assert.deepEqual(store.read(f),row)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
if(fs.existsSync('.git'))for(const name of ['desktop/app/README.txt','desktop/app/public/cards.js']){
 for(const flag of ['true','false']){
  const data=execFileSync('git',['-c','core.autocrlf='+flag,'cat-file','--filters','--path='+name,'HEAD:'+name])
  assert(data.equals(fs.readFileSync(name)))
 }
}
console.log('PASS one-use launch, expiry, protected seat migration and Git checkout bytes')
