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
const session=crypto.randomUUID(),pc=create(main,session,()=>{},dev,{dynamicPort:true})
const origin='https://127.0.0.1:39910',file=path.join(dir,'devices.json')
let g
try{
 pc.listen(0,'127.0.0.1');await once(pc,'listening')
 const port=pc.address().port
 g=gateway(origin,session,file,undefined,port)
 g.server.listen(39910,'127.0.0.1');await once(g.server,'listening')
 const local='http://127.0.0.1:'+port
 const stream=await fetch(local+'/local/live',{method:'POST',headers:{origin:local,'x-office':session,'x-settalk-space':'development'},body:'{}',signal:AbortSignal.timeout(6000)})
 assert.match(stream.headers.get('content-type'),/text\/event-stream/)
 const reader=stream.body.pipeThrough(new TextDecoderStream()).getReader()
 const frame=(await reader.read()).value
 assert(frame.startsWith('data: ')&&Array.isArray(JSON.parse(frame.slice(6))))
 await reader.cancel()
 console.log('PASS authenticated development SSE, parsed event and disconnect')
 const changes=(headers={})=>fetch(local+'/local/changes',{method:'POST',headers:{origin:local,'x-office':session,'x-settalk-space':'development',...headers},body:'{}',signal:AbortSignal.timeout(6000)})
 assert.equal((await changes({'x-office':'invalid'})).status,403)
 assert.equal((await changes({'x-remote-device':'managed'})).status,403)
 const channel=(await changes()).body.pipeThrough(new TextDecoderStream()).getReader()
 assert.equal((await channel.read()).value,'data: {}\n\n')
 dev.notify()
 assert.equal((await channel.read()).value,'data: {}\n\n')
 await channel.cancel()
 console.log('PASS authenticated event stream, payload-free notification and remote denial')
 let cookie=''
 const post=(p,d={},headers={})=>fetch(origin.replace('https','http')+p,{method:'POST',headers:{connection:'close',origin,cookie,'content-type':'application/json',...headers},body:JSON.stringify(d)})
 const pair=async manage=>{
  const link=new URL(g.pair(manage).link)
  assert.equal(link.searchParams.has('manage'),manage===true)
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
 await new Promise(done=>g.server.close(done))
 g=gateway(origin,session,file,undefined,port)
 g.server.listen(39910,'127.0.0.1');await once(g.server,'listening')
 const resumed=await post('/api/state',{},space)
 assert.equal(resumed.status,200);assert((await resumed.json()).devOffice)
 assert.equal((await post('/api/board',{action:'new'})).status,403)
 assert.equal((await post('/local/secretary',{op:'accept'})).status,403)
 console.log('PASS gateway restart retains device and office, expires recent approval')
 const first=cookie
 const id=g.list().find(d=>d.role==='manage').id
 await pair('view')
 assert.equal((await post('/api/state')).status,200)
 assert.equal((await post('/api/send',{text:'blocked'})).status,403)
 assert.equal((await post('/api/board',{action:'new'})).status,403)
 assert.equal((await post('/local/project',{op:'status'})).status,403)
 const second=cookie
 g.revoke(id)
 assert.equal((await post('/api/state')).status,200)
 cookie=first
 assert.equal((await post('/local/room-feed')).status,403)
 cookie=second
 g.block(true);assert.equal((await post('/api/state')).status,403);g.block(false)
 assert(!JSON.stringify(g.list()).includes(cookie.split('=')[1]))
 console.log('PASS private device list, read-only role, individual revocation and blocked gateway')
 g.revoke()
 assert.equal((await post('/local/room-feed')).status,403)
 console.log('PASS tablet scopes, pairing, origin, PC isolation and revocation')
}finally{
 // Wait for the PC close listener to release the desk database before unlinking on Windows.
 for(const server of [g?.server,pc]){
  if(!server?.listening)continue
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})
 }
 main.close();dev.close()
 await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:6,retryDelay:120})
}
