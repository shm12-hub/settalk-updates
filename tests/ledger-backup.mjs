import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {storage} from '../desktop/app/server.mjs'
import {secretary} from '../desktop/app/secretary.mjs'
import {miniapp,retryOutbox} from '../desktop/app/miniapp-store.mjs'
import {ledgerBackup} from '../desktop/app/ledger-backup.mjs'

const root=mkdtempSync(path.join(tmpdir(),'settalk-ledger-check-'))
const password='synthetic-only-password'
const opened=new Set()
function start(label){
 const dir=path.join(root,label)
 const main=storage(dir),dev=storage(path.join(dir,'development'),'settalk-development')
 const desk=secretary(main,dev)
 desk.freeze()
 const close=()=>{desk.close();dev.close();main.close();opened.delete(close)}
 opened.add(close)
 return {main,dev,desk,close}
}
function sql(env,name,fn){
 const db=new DatabaseSync(name==='orders'?env.DB.officeDesk.orderPath:path.join(env.dir,name+'.sqlite'))
 try{return fn(db)}finally{db.close()}
}
const read=(env,name,q)=>sql(env,name,db=>db.prepare(q).all().map(r=>({...r})))
function snapshot(env){
 return [env.readOffice(),...['ledger','events','views','shapes','extra_values'].map(t=>read(env,'miniapps','SELECT * FROM '+t+' ORDER BY rowid')),
 ...['ledger_receipts','ledger_links'].map(t=>read(env,'office','SELECT * FROM '+t+' ORDER BY rowid')),
 read(env,'orders',"SELECT * FROM app_receipts WHERE office='"+env.officeKey+"' ORDER BY rowid")]
}
const deliver=(env,desk)=>e=>{env.ledger.receive(e);desk.appReceipt(env.officeKey,e)}
function save(env,desk,app,rev,data,send=deliver(env,desk)){
 const run=d=>miniapp(env.dir,{app,...d},send,env.ledger)
 const {id}=run({op:'preview',rev,...data})
 return run({op:'commit',id})
}
const backup=env=>ledgerBackup(env,{op:'backup',password}).file
const inspect=(env,file)=>ledgerBackup(env,{op:'inspect',password,file})
function restore(env,file,confirmation=inspect(env,file).confirmation){
 return ledgerBackup(env,{op:'restore',file,password,confirmation})
}
const row=(id,state='완료')=>[id,'합성기록','2026-12-01','10:00','60',state]
try{
 const src=start('source')
 const {main:a,dev:b,desk}=src
 save(b,desk,'volunteer',0,{values:row('OTHER')})
 for(const [app,state] of [['volunteer','완료'],['issue','해결'],['content','게시']]){
  save(a,desk,app,0,{values:row('private-'+app,state)})
  miniapp(a.dir,{app,op:'link',rev:1},null,a.ledger)
 }
 save(a,desk,'volunteer',1,{extras:['메모']})
 save(a,desk,'volunteer',2,{values:[...row('002'),'hidden-synthetic']})
 save(a,desk,'volunteer',3,{columns:[0,2,3]})
 const original=read(a,'miniapps',"SELECT id FROM ledger WHERE person='002'")[0]
 save(a,desk,'volunteer',4,{row:original.id,remove:true})
 const fail=()=>{throw Error('stop')}
 assert(save(a,desk,'issue',1,{values:row('003','해결')},e=>{a.ledger.receive(e);fail()}).pending)
 assert(save(a,desk,'volunteer',5,{values:[...row('004'),'pending']},fail).pending)
 const file=backup(a)
 assert(!file.includes('hidden-synthetic'))
 const expected=snapshot(a)
 const dst=start('target')
 const x=dst.main
 const preview=inspect(x,file)
 assert.equal(preview.pending,2)
 assert.equal(preview.cards,3)
 assert.throws(()=>inspect(dst.dev,file),/사무실/)
 assert.throws(()=>inspect(x,'id,name\n001,fake'),/CSV/)
 assert.throws(()=>ledgerBackup(x,{op:'inspect',file,password:'wrong-password'}))
 assert.throws(()=>inspect(x,file.slice(0,-8)))
 const altered=file.slice(0,130)+(file[130]==='A'?'B':'A')+file.slice(131)
 const baseline=snapshot(x)
 assert.throws(()=>restore(x,altered,preview.confirmation))
 assert.throws(()=>restore(x,file,'wrong'))
 assert.deepEqual(snapshot(x),baseline)
 sql(x,'office',db=>db.exec("CREATE TRIGGER abort_restore BEFORE INSERT ON office_header BEGIN SELECT RAISE(ABORT,'injected'); END"))
 assert.throws(()=>restore(x,file,preview.confirmation),/injected/)
 assert.deepEqual(snapshot(x),baseline)
 sql(x,'office',db=>db.exec('DROP TRIGGER abort_restore'))
 restore(x,file,preview.confirmation)
 assert.deepEqual(snapshot(x),expected)
 assert.equal(restore(x,file).duplicate,true)
 assert.deepEqual(snapshot(x),expected)
 assert.equal(dst.dev.readOffice(),null)
 assert(!JSON.stringify(snapshot(x)).includes('OTHER'))
 console.log('PASS encrypted archive, 3 ledgers, hidden/deleted rows, pending and received records, cards and links')
 console.log('PASS office rejection, CSV rejection, wrong password, truncation, corruption and late transaction rollback')
 dst.close()
 const restart=start('target')
 const y=restart.main
 assert.deepEqual(snapshot(y),expected)
 retryOutbox(y.dir,deliver(y,restart.desk))
 const final=snapshot(y)
 assert.equal(final[2].filter(e=>!e.sent).length,0)
 assert.equal(final[6].length,preview.events)
 assert.equal(final[8].length,preview.events)
 assert.equal(final[0].cards.length,3)
 assert.equal(restore(y,file).duplicate,true)
 retryOutbox(y.dir,deliver(y,restart.desk))
 assert.deepEqual(snapshot(y),final)
 console.log('PASS restart and repeated import before/after delivery, no duplicate event or card')
 for(const stage of ['approve','done']){
  const env=start(stage).main
  const s={team:[],log:[],jobs:[],invites:[],title:'test',cards:[{...expected[0].cards[0],stage,result:'protected'}]}
  env.DB.prepare('INSERT OR IGNORE INTO offices (id,rev,data) VALUES (?,1,?)').bind(env.officeKey,JSON.stringify(s)).run()
  assert.throws(()=>restore(env,file,preview.confirmation),/충돌/)
  assert.deepEqual(env.readOffice(),s)
  assert.deepEqual(snapshot(env).slice(1),baseline.slice(1))
 }
 assert.throws(()=>inspect(y,backup(a)),/빈 대장/)
 const runDst=start('run-target')
 const setCards=(env,state)=>{
  const prior=read(env,'office','SELECT rev FROM offices')[0]
  if(prior)env.DB.prepare('UPDATE offices SET data=?,rev=rev+1 WHERE id=? AND rev=?').bind(JSON.stringify(state),env.officeKey,prior.rev).run()
  else env.DB.prepare('INSERT OR IGNORE INTO offices (id,rev,data) VALUES (?,1,?)').bind(env.officeKey,JSON.stringify(state)).run()
 }
 const before=a.readOffice()
 for(const [i,c] of before.cards.entries()){
  c.stage=['done','approve','doing'][i]
  c.result='합성결과'+i
  c.run={id:randomUUID(),rev:1,used:1,cap:6,status:'확인',closed:i===0?'확정':''}
 }
 setCards(a,before)
 const unrelated={id:randomUUID(),project:'보존',text:'다른 일',version:2,stage:'done',result:'old'}
 setCards(runDst.main,{title:'test',invites:[],team:[],jobs:[],log:[],cards:[unrelated]})
 const runs=backup(a)
 const seen=inspect(runDst.main,runs)
 const initial=snapshot(runDst.main)
 sql(runDst.main,'miniapps',db=>db.exec("CREATE TRIGGER fail_final BEFORE INSERT ON restored_ledgers BEGIN SELECT RAISE(ABORT,'late failure'); END"))
 assert.throws(()=>restore(runDst.main,runs,seen.confirmation),/late failure/)
 assert.deepEqual(snapshot(runDst.main),initial)
 assert.equal(read(runDst.main,'orders','SELECT COUNT(*) AS n FROM orders')[0].n,0)
 sql(runDst.main,'miniapps',db=>db.exec('DROP TRIGGER fail_final'))
 console.log('PASS rollback after order, board, link and receipt writes at final marker failure')
 restore(runDst.main,runs)
 const restored=runDst.main.readOffice().cards
 assert.deepEqual(restored.at(-1),unrelated)
 assert.deepEqual(restored.slice(0,3).map(c=>[c.stage,c.result]),before.cards.map(c=>[c.stage,c.result]))
 assert.match(restored[2].run.reason,/중지/)
 assert.equal(read(runDst.main,'orders','SELECT * FROM orders').length,3)
 assert.equal(restore(runDst.main,runs).duplicate,true)
 assert.equal(read(runDst.main,'orders','SELECT * FROM orders').length,3)
 const devArchive=backup(b)
 restore(runDst.dev,devArchive)
 assert.equal(snapshot(runDst.dev)[1][0].person,'OTHER')
 assert.equal(snapshot(runDst.main)[1].length,expected[1].length)
 assert.deepEqual(runDst.main.readOffice().cards,restored)
 console.log('PASS restored run states, manual resume only, shared receipt DB and unrelated completed card')
 console.log('PASS approval and completed card conflict protection, existing ledger not overwritten')
}finally{
 for(const close of opened)close()
 rmSync(root,{recursive:true,force:true,maxRetries:5})
}
