import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage} from '../desktop/app/server.mjs'
import {office as cloudOffice} from '../web/worker/office.js'
import {office as pcOffice} from '../desktop/app/worker/office.js'
import {directPhotoControl,forwardDirectPhoto,directOrigin} from '../web/worker/direct-photos.js'
import {directPhotos} from '../desktop/app/direct-photos.mjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'direct-photo-'))
const web=storage(path.join(dir,'web')),pc=storage(path.join(dir,'pc'))
const uid='settalk-personal',owner='cloud-owner'
let saved=null,device,port,offline=false,tunnelNumber=0
const store={read:()=>saved,write:s=>saved=structuredClone(s),clear:()=>saved=null}
const cloudFetch=async(url,o)=>{
 assert(url.startsWith('https://'))
 if(offline)throw Error('offline')
 return fetch('http://127.0.0.1:'+port+new URL(url).pathname,o)
}
const pcFetch=async(url,o)=>{
 const d=JSON.parse(o.body),op=url.endsWith('-heartbeat')?'heartbeat':'disconnect'
 try{return new Response(JSON.stringify(await directPhotoControl(web.DB,null,op,d,cloudFetch)))}
 catch{return new Response('{}',{status:400})}
}
const makeTunnel=async p=>{port=p;return {origin:'https://photos-'+(++tunnelNumber)+'.trycloudflare.com',close(){}}}
const publicCall=(op,d={})=>cloudOffice(web.DB,owner,op,d)
const privateCall=(op,d={})=>pcOffice(pc.DB,uid,op,d)
const photo='data:image/jpeg;base64,'+fs.readFileSync(new URL('./fixtures/profile.jpg',import.meta.url)).toString('base64')
const actors=[]
try{
 for(const name of ['Dot','Muse']){
  const provider=name==='Dot'?'dot':'browser'
  const remote=await publicCall('invite',{name,provider,role:'자료',level:1});await publicCall('enter',{ticket:remote.ticket,portrait:photo})
  const local=await privateCall('invite',{name,provider,role:'자료',level:1});await privateCall('enter',{ticket:local.ticket})
  actors.push({remote,local,provider})
 }
 await privateCall('send',{text:'기존 대화 보존'})
 const original=await privateCall('state')
 device=directPhotos(pc,{store,makeTunnel,fetcher:pcFetch,interval:999999})
 const connected=await device.command({op:'connect'}),parts=new URLSearchParams(connected.link.split('#')[1])
 const link={origin:parts.get('origin'),secret:parts.get('key')}
 const offer=await fetch('http://127.0.0.1:'+port+'/offer',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 assert.equal(offer.status,403)
 const paired=await directPhotoControl(web.DB,owner,'link',link,cloudFetch)
 assert.equal(paired.names.length,2)
 assert((await device.command({op:'status'})).connected)
 const row=()=>web.DB.prepare('SELECT data FROM offices LIMIT 1').bind().first()
 assert(!JSON.stringify(JSON.parse((await row()).data).team).includes(photo))
 assert((await privateCall('state')).team.every(a=>a.portrait===photo))
 const a=actors[0]
 await forwardDirectPhoto(web.DB,owner,'portrait',{ticket:a.remote.ticket,remove:true},cloudOffice,cloudFetch)
 assert(!(await privateCall('state')).team.find(p=>p.id===a.local.id).portrait)
 await forwardDirectPhoto(web.DB,owner,'portrait',{ticket:a.remote.ticket,portrait:photo},cloudOffice,cloudFetch)
 assert.equal((await forwardDirectPhoto(web.DB,owner,'state',{ticket:a.remote.ticket},cloudOffice,cloudFetch)).portrait,photo)
 await assert.rejects(forwardDirectPhoto(web.DB,owner,'portrait',{ticket:a.remote.ticket,id:actors[1].remote.id,remove:true},cloudOffice,cloudFetch))
 await assert.rejects(forwardDirectPhoto(web.DB,owner,'portrait',{ticket:a.remote.ticket,portrait:'data:image/svg+xml,invalid'},cloudOffice,cloudFetch))
 assert.equal((await privateCall('state')).team.find(p=>p.id===a.local.id).portrait,photo)
 assert(!JSON.stringify(JSON.parse((await row()).data).team).includes(photo))
 const beforeOffline=await privateCall('state');offline=true
 await assert.rejects(forwardDirectPhoto(web.DB,owner,'portrait',{ticket:a.remote.ticket,remove:true},cloudOffice,cloudFetch))
 assert.deepEqual((await privateCall('state')).team.map(p=>p.portrait),beforeOffline.team.map(p=>p.portrait))
 offline=false;device.close();device=directPhotos(pc,{store,makeTunnel,fetcher:pcFetch,interval:999999})
 await new Promise(r=>setTimeout(r,50));await device.tick()
 assert.equal(JSON.parse((await row()).data).directProfileBridge.origin,device.origin)
 assert.equal((await forwardDirectPhoto(web.DB,owner,'state',{ticket:a.remote.ticket},cloudOffice,cloudFetch)).portrait,photo)
 const local=await privateCall('state');assert.deepEqual(local.log,original.log);assert.deepEqual(local.team.map(p=>p.id),original.team.map(p=>p.id))
 await device.command({op:'disconnect'});assert.equal(saved,null);assert(!JSON.parse((await row()).data).directProfileBridge)
 assert.throws(()=>directOrigin('https://127.0.0.1'))
 console.log('PASS live HTTP PC receiver, existing invitation forwarding, cloud-to-PC photo move, no cloud photo persistence, guest isolation, offline failure, restart URL refresh, record preservation and disconnect')
}finally{device?.close();web.close();pc.close();fs.rmSync(dir,{recursive:true,force:true})}
