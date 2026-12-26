// Optional local integration test. Requires the desktop loopback port to be free.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {once} from 'node:events'
import {storage,create} from '../desktop/app/server.mjs'
import {gateway} from '../desktop/app/remote.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tablet-'))
const main=storage(dir),dev=storage(path.join(dir,'dev'),'settalk-development')
const session=crypto.randomUUID(),pc=create(main,session,()=>{},dev)
const origin='https://127.0.0.1:39910',g=gateway(origin,session)
try{
 pc.listen(39178,'127.0.0.1');await once(pc,'listening')
 g.server.listen(39910,'127.0.0.1');await once(g.server,'listening')
 let cookie=''
 const post=(p,d={},headers={})=>fetch(origin.replace('https','http')+p,{method:'POST',headers:{origin,cookie,'content-type':'application/json',...headers},body:JSON.stringify(d)})
 const pair=async manage=>{
  const link=new URL(g.pair(manage).link)
  assert.equal(link.searchParams.has('manage'),manage)
  const headers={'x-pair':link.hash.slice(6)}
  const r=await post('/local/pair',{},headers)
  assert.equal(r.status,200)
  cookie=r.headers.get('set-cookie').split(';')[0]
  assert.equal((await post('/local/pair',{},headers)).status,403)
 }
 const space={'x-settalk-space':'development'}
 await pair(false)
 assert.equal((await post('/local/room-feed?manage=1',{}, {'x-remote-device':'managed'})).status,403)
 assert.equal((await post('/api/state',{},space)).status,403)
 await pair(true)
 const state=await post('/api/state',{},space)
 assert.equal(state.status,200)
 assert((await state.json()).devOffice)
 assert.equal((await post('/local/room-feed',{},space)).status,200)
 assert.equal((await post('/local/secretary',{op:'view'})).status,200)
 for(const op of ['ig-connect','reference','individual-save'])assert.equal((await post('/local/secretary',{op,post:true})).status,403)
 assert.equal((await post('/local/quit')).status,403)
 assert.equal((await post('/local/room-feed',{}, {origin:'https://example.invalid'})).status,403)
 g.revoke()
 assert.equal((await post('/local/room-feed')).status,403)
 console.log('PASS tablet scopes, pairing, origin, PC isolation and revocation')
}finally{g.server.close();pc.close();main.close();dev.close();fs.rmSync(dir,{recursive:true,force:true})}
