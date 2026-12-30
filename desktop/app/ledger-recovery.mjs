// WAL commits are durable per file. Keep a separate intent until all three
// markers are visible. Recovery can itself be interrupted and run again.
import {DatabaseSync} from 'node:sqlite'
import {randomUUID,createHash} from 'node:crypto'
import {existsSync,lstatSync} from 'node:fs'
import path from 'node:path'
import {saveOffice} from './office-store.mjs'

const names=['main','board0','recovery']
const guard=ok=>{if(!ok)throw Error('관리대장 복원 상태가 달라 자동 정리를 중단했습니다. 기존 파일을 보존하세요.')}
const fingerprint=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
const query=(db,scope,office)=>db.prepare('SELECT * FROM '+scope+'.ledger_restore_part WHERE office=?').get(office)

export function attachStores(db,dir,orders){
 db.prepare('ATTACH DATABASE ? AS board0').run(path.join(dir,'office.sqlite'))
 db.prepare('ATTACH DATABASE ? AS recovery').run(orders)
 for(const scope of names)db.exec('PRAGMA '+scope+'.synchronous=FULL')
}
export function prepareRestore(db,office,hash){
 for(const scope of names)db.exec('CREATE TABLE IF NOT EXISTS '+scope+'.ledger_restore_part(office TEXT PRIMARY KEY,token TEXT,proof TEXT)')
 db.exec('CREATE TABLE IF NOT EXISTS ledger_restore_intent(office TEXT PRIMARY KEY,token TEXT,hash TEXT)')
 const token=randomUUID()
 db.prepare('INSERT INTO ledger_restore_intent VALUES(?,?,?)').run(office,token,hash)
 return token
}
function state(db,scope,office,ids){
 if(scope==='main')return ['ledger','events','extra_values','views','shapes'].map(t=>db.prepare('SELECT * FROM main.'+t+' ORDER BY rowid').all())
 const rows=t=>db.prepare('SELECT * FROM '+scope+'.'+t+' WHERE office=? ORDER BY rowid').all(office)
 if(scope==='board0')return [db.prepare('SELECT rev,data FROM board0.offices WHERE id=?').get(office),rows('ledger_links'),rows('ledger_receipts')]
 return [rows('app_receipts'),ids.map(id=>db.prepare('SELECT * FROM recovery.orders WHERE id=?').get(id))]
}
export function markRestore(db,office,token,original,cards){
 for(const scope of names){
  const ids=scope==='recovery'?cards.flatMap(c=>c.run?[c.run.id]:[]):[]
  const proof={ids,checksum:fingerprint(state(db,scope,office,ids))}
  if(scope==='board0'&&cards.length){
   proof.previous=original?{rev:original.rev,hadCards:Array.isArray(JSON.parse(original.data).cards),count:cards.length}:null
  }
  db.prepare('INSERT OR REPLACE INTO '+scope+'.ledger_restore_part VALUES(?,?,?)').run(office,token,JSON.stringify(proof))
 }
}
function undo(db,scope,office,hash,proof){
 guard(proof.checksum===fingerprint(state(db,scope,office,proof.ids)))
 if(scope==='main'){
  // The restore precondition requires all five tables to have been empty.
  for(const name of ['ledger','events','extra_values','views','shapes'])db.exec('DELETE FROM main.'+name)
  db.prepare('DELETE FROM restored_ledgers WHERE office=? AND hash=?').run(office,hash)
 }else if(scope==='board0'){
  for(const t of ['ledger_links','ledger_receipts'])db.prepare('DELETE FROM board0.'+t+' WHERE office=?').run(office)
  if(proof.previous===null){
   db.prepare('DELETE FROM board0.cards WHERE office=?').run(office)
   db.prepare('DELETE FROM board0.office_header WHERE id=?').run(office)
  }else if(proof.previous){
   const prior=JSON.parse(db.prepare('SELECT data FROM board0.offices WHERE id=?').get(office).data)
   prior.cards.splice(0,proof.previous.count)
   if(!proof.previous.hadCards)delete prior.cards
   saveOffice(db,'board0.',office,JSON.stringify(prior),null,proof.previous.rev)
  }
 }else{
  db.prepare('DELETE FROM recovery.app_receipts WHERE office=?').run(office)
  for(const id of proof.ids)db.prepare('DELETE FROM recovery.orders WHERE id=?').run(id)
 }
}
export function reconcile(db,office){
 db.exec('BEGIN IMMEDIATE')
 try{
  const intent=db.prepare('SELECT token,hash FROM ledger_restore_intent WHERE office=?').get(office)
  if(!intent)return
  const parts=names.map(scope=>[scope,query(db,scope,office)]).filter(([,part])=>part?.token===intent.token)
  if(parts.length!==names.length){
   for(const [scope,part] of parts){
    undo(db,scope,office,intent.hash,JSON.parse(part.proof))
    db.prepare('DELETE FROM '+scope+'.ledger_restore_part WHERE office=?').run(office)
   }
   // Keep the intent durable until every compensating commit finishes.
   db.exec('COMMIT; BEGIN IMMEDIATE')
  }
  db.prepare('DELETE FROM ledger_restore_intent WHERE office=? AND token=?').run(office,intent.token)
  db.exec('COMMIT')
 }finally{if(db.isTransaction)db.exec('ROLLBACK')}
}
export function recoverLedger(env,orders){
 const file=path.join(env.dir,'miniapps.sqlite')
 if(!existsSync(file))return
 guard(lstatSync(file).isFile())
 const db=new DatabaseSync(file,{timeout:3000})
 try{
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ledger_restore_intent'").get())return
  if(!db.prepare('SELECT 1 FROM ledger_restore_intent WHERE office=?').get(env.officeKey))return
  guard(existsSync(orders)&&existsSync(path.join(env.dir,'office.sqlite')))
  attachStores(db,env.dir,orders)
  reconcile(db,env.officeKey)
 }finally{db.close()}
}
