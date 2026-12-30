import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {spawnSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage} from '../desktop/app/server.mjs'
import {secretary} from '../desktop/app/secretary.mjs'
import {ledgerBackup} from '../desktop/app/ledger-backup.mjs'
import {recoverLedger} from '../desktop/app/ledger-recovery.mjs'
import {miniapp} from '../desktop/app/miniapp-store.mjs'

const password='synthetic-test-only'
const names=['miniapps','office','orchestration']
function open(dir){
 const env=storage(dir),desk=secretary(env,null)
 desk.freeze()
 return {env,desk,close(){desk.close();env.close()}}
}
function use(dir,name,fn){
 const db=new DatabaseSync(path.join(dir,name+'.sqlite'))
 try{return fn(db)}finally{db.close()}
}
function restore(env,file){
 const {confirmation}=ledgerBackup(env,{op:'inspect',file,password})
 return ledgerBackup(env,{op:'restore',file,password,confirmation})
}
const saved={id:'original',stage:'done',project:'existing',text:'기존 업무',result:'변경 금지'}
function seed(env){
 env.DB.prepare('INSERT OR IGNORE INTO offices (id,rev,data) VALUES (?,1,?)').bind(env.officeKey,JSON.stringify({team:[],log:[],jobs:[],invites:[],cards:[saved]})).run()
}
function check(env,committed){
 const expected=Number(committed)
 const s=env.readOffice()
 assert.deepEqual(s.cards.at(-1),saved)
 assert.equal(s.cards.length,1+expected)
 const counts=[{ledger:40,events:1,restored_ledgers:1,ledger_restore_intent:0},{ledger_links:1,ledger_receipts:1},{app_receipts:1,orders:1}]
 names.forEach((name,i)=>use(env.dir,name,db=>{
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  for(const [table,n] of Object.entries(counts[i]))assert.equal(db.prepare('SELECT count(*) n FROM '+table).get().n,expected*n,table)
 }))
}
function interrupt(dir,point){
 const p=open(dir)
 seed(p.env)
 const file=fs.readFileSync(path.join(dir,'..','test.stledger'),'utf8')
 const orig=DatabaseSync.prototype.exec
 let active=false,hit=false
 DatabaseSync.prototype.exec=function(sql){
  if(sql==='BEGIN IMMEDIATE'&&this.prepare("SELECT 1 FROM sqlite_master WHERE name='ledger_restore_intent'").get()&&this.prepare('SELECT 1 FROM ledger_restore_intent').get()){
   active=true
   if(point.startsWith('full-')&&!hit){
    hit=true
    const scope=point.slice(5)
    const n=this.prepare('PRAGMA '+scope+'.page_count').get().page_count
    orig.call(this,'PRAGMA '+scope+'.max_page_count='+n)
   }
  }
  if(active&&sql==='COMMIT'){
   if(point==='before')process.kill(process.pid,'SIGKILL')
   if(point==='after'){orig.call(this,sql);process.kill(process.pid,'SIGKILL')}
  }
  return orig.call(this,sql)
 }
 try{
  assert.throws(()=>restore(p.env,file),/저장 공간이 부족/)
  assert(hit)
  check(p.env,false)
 }finally{DatabaseSync.prototype.exec=orig;p.close()}
}
function run(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ledger-fault-'))
 try{
  const src=open(path.join(root,'source'))
  const run=d=>miniapp(src.env.dir,{app:'content',...d},e=>{src.env.ledger.receive(e);src.desk.appReceipt(src.env.officeKey,e)},src.env.ledger)
  const {id}=run({op:'preview',rev:0,raw:Array.from({length:40},(_,i)=>[i,'data'.repeat(25),'2026-12-30','10:00',i,'게시'].join('\t')).join('\n')})
  run({op:'commit',id});run({op:'link',rev:1})
  const s=src.env.readOffice()
  Object.assign(s.cards[0],{stage:'done',result:'result'.repeat(3000),run:{id:randomUUID(),rev:1,used:1,cap:6,closed:'확정'}})
  const rev=use(src.env.dir,'office',db=>db.prepare('SELECT rev FROM offices').get().rev)
  src.env.DB.prepare('UPDATE offices SET data=?,rev=rev+1 WHERE id=? AND rev=?').bind(JSON.stringify(s),src.env.officeKey,rev).run()
  const {file}=ledgerBackup(src.env,{op:'backup',password})
  fs.writeFileSync(path.join(root,'test.stledger'),file)
  src.close()
  for(const point of ['before','after','full-main','full-board0','full-recovery']){
   const dir=path.join(root,point)
   const proc=spawnSync(process.execPath,[import.meta.filename,dir,point],{timeout:30000,encoding:'utf8'})
   if(point.startsWith('full-'))assert.equal(proc.status,0,proc.stderr)
   else{
    assert.ifError(proc.error)
    assert(process.platform==='win32'?proc.status!==0&&!proc.stderr:proc.signal==='SIGKILL',proc.stderr)
   }
   // Checkpoint the synthetic files without starting application recovery.
   for(const name of names)use(dir,name,db=>db.exec('PRAGMA wal_checkpoint(TRUNCATE)'))
   console.log('PASS restore interruption',point)
  }
  // The two killed processes used different nonces. Model one transaction
  // by matching only the intent's token before combining pre/post files.
  const token=use(path.join(root,'after'),'miniapps',db=>db.prepare('SELECT token FROM ledger_restore_intent').get().token)
  use(path.join(root,'before'),'miniapps',db=>db.prepare('UPDATE ledger_restore_intent SET token=?').run(token))
  for(let mask=0;mask<8;mask++){
   const dir=path.join(root,'mask'+mask)
   fs.mkdirSync(dir)
   names.forEach((name,i)=>fs.copyFileSync(path.join(root,(mask&(1<<i))?'after':'before',name+'.sqlite'),path.join(dir,name+'.sqlite')))
   if(mask===3){
    // If another writer intervenes before recovery, do not erase its edits.
    const env=storage(dir)
    try{
     const original=use(dir,'office',db=>db.prepare('SELECT rev FROM office_header').get().rev)
     use(dir,'office',db=>db.exec('UPDATE office_header SET rev=rev+1'))
     assert.throws(()=>recoverLedger(env,path.join(dir,'orchestration.sqlite')),/자동 정리/)
     assert.equal(use(dir,'miniapps',db=>db.prepare('SELECT count(*) n FROM ledger').get().n),40)
     assert.equal(env.readOffice().cards.length,2)
     use(dir,'office',db=>db.prepare('UPDATE office_header SET rev=?').run(original))
     console.log('PASS changed board blocks compensation without losing ledger or cards')
    }finally{env.close()}
   }
   const p=open(dir)
   try{
    check(p.env,mask===7)
    const result=restore(p.env,file)
    assert.equal(!!result.duplicate,mask===7)
    check(p.env,true)
   }finally{p.close()}
   const next=open(dir)
   try{check(next.env,true);assert(restore(next.env,file).duplicate)}finally{next.close()}
  }
  console.log('PASS all 8 simulated WAL file combinations, retry, duplicate and second restart')
 }finally{fs.rmSync(root,{recursive:true,force:true,maxRetries:5})}
}
if(process.argv[2])interrupt(process.argv[2],process.argv[3])
else run()
