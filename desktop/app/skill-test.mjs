import os from "node:os"
import path from "node:path"
import {secretary} from './secretary.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),"desk-check-"))
const staff=['a','b','c'].map((name,i)=>({name,id:name,provider:i?'agy':'codex',kind:'guest',config:{model:name},role:'작성',chatVersion:1,last:Date.now()}))
const env={dir,DB:{},readOffice:()=>({team:staff})}
let desk=secretary(env)
const exec=d=>desk.command(d)
const post=options=>exec({op:'submit',goal:'테스트',id:crypto.randomUUID(),scope:0,cap:2,...options}).jobs[0]
const handle=(op,who,c,more)=>env.DB.officeDesk.handle(who,op,{id:c.key,stage:'draft',...more})
const get=id=>exec({op:'view'}).jobs.find(j=>j.id===id)
const act=(op,j,more)=>exec({op,id:j.id,rev:j.rev,...more})
const restart=()=>{desk.close();desk=secretary(env)}
const lib=()=>exec({op:'view'}).skills
const save=opts=>exec({op:'skill-save',skillsRevision:lib().revision,name:'자료 조사',method:'HIDDEN_METHOD',criteria:'CHECK_ONE',preferred:'0:c',...opts}).skills
try{
 const secret='sk-'+ 'x'.repeat(36)
 const before=desk.stamp()
 assert.throws(()=>save({method:secret}),/인증 정보/)
 assert.throws(()=>post({goal:'Bearer '+ 'd'.repeat(32)}),/인증 정보/)
 assert.throws(()=>exec({op:'prefs',memo:'비밀번호='+'t'.repeat(10)}),/인증 정보/)
 assert.equal(lib().items.length,0)
 assert.deepEqual(before,desk.stamp())
 const one=save().items[0]
 assert.notDeepEqual(before,desk.stamp())
 const online=desk.stamp()
 staff[0].last=0
 assert.notDeepEqual(online,desk.stamp())
 staff[0].last=Date.now()
 console.log('PASS sensitive data checks, no rejected writes, skills and presence invalidate feed')
 assert.throws(()=>save({name:' 자료  조사 '}))
 assert.throws(()=>save({method:' ',name:'B'}))
 assert.throws(()=>save({skillsRevision:0,name:'B'}))
 assert.throws(()=>save({preferred:'1:c',name:'B'}))
 restart()
 assert.deepEqual(lib().items,[one])
 const two=save({name:'B',method:'HIDDEN_TWO',criteria:'CHECK_TWO'}).items[1]
 const opts={skillsRevision:2,skillIds:[one.id,two.id],strict:true,cap:8}
 assert.throws(()=>post({...opts,skillIds:[one.id,one.id]}))
 assert.throws(()=>post({...opts,skillIds:[one.id,two.id,'x','y']}))
 assert.throws(()=>post({...opts,skillIds:['x']}))
 const j=post(opts)
 assert(!JSON.stringify(j).includes('HIDDEN'))
 const c=j.tasks[0].call
 assert.equal(c.id,'c')
 save({skillId:one.id,method:'NEW',criteria:'NEW_CHECK'})
 exec({op:'skill-delete',skillsRevision:3,skillId:two.id})
 assert.throws(()=>post(opts))
 const text=handle('chat-start',staff[2],c).text
 for(const v of ['HIDDEN_METHOD','HIDDEN_TWO','CHECK_ONE','CHECK_TWO'])assert(text.includes(v))
 handle('chat-end',staff[2],c,{text:'결과물'})
 desk.tick()
 const r=get(j.id).tasks[0].call
 assert.notEqual(r.id,'c')
 const reviewer=staff.find(a=>a.id===r.id)
 const review=handle('chat-start',reviewer,r).text
 assert(review.includes('CHECK_ONE')&&review.includes('CHECK_TWO')&&!/NEW|HIDDEN/.test(review))
 handle('chat-end',reviewer,r,{text:'통과\n조건 확인'})
 assert.equal(lib().items.length,1)
 staff[2].last=0
 const fresh=post({skillsRevision:4,skillIds:[one.id]}).tasks[0].call
 assert.notEqual(fresh.id,'c')
 assert.match(handle('chat-start',staff.find(a=>a.id===fresh.id),fresh).text,/NEW_CHECK/)
 console.log('PASS skills CRUD, revision, restart, routing, fallback, freeze, isolated review')
}finally{desk.close();fs.rmSync(dir,{recursive:true,force:true})}
