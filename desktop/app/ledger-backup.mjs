import {attachStores,prepareRestore,markRestore,reconcile} from './ledger-recovery.mjs'
import {DatabaseSync} from 'node:sqlite'
import {createCipheriv,createDecipheriv,createHash,randomBytes,scryptSync} from 'node:crypto'
import path from 'node:path'
import {initLedger,templates,validate} from './miniapp-store.mjs'
import {saveOffice} from './office-store.mjs'
import {officeLimit} from './worker/limits.js'

const format='settalk-ledgers-v1'
const max=24*1024*1024
const tables={
 ledger:'app,id,person,topic,day,time,amount,status,deleted',
 extra_values:'row_id,body',shapes:'app,extras',views:'app,cols',
 events:'id,app,rev,body,sent',
 'board0.ledger_receipts':'office,event,app,rev',
 'board0.ledger_links':'office,app,card,rev',
 'recovery.app_receipts':'event_id,office,app,rev'
}
function check(ok,msg='관리대장 백업의 구성 또는 연결이 손상됐습니다.'){
 if(!ok)throw Error(msg)
}
const validId=id=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)
const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
function encode(data,password){
 const plain=Buffer.from(JSON.stringify(data))
 check(plain.length<=max,'백업이 24 MiB를 초과합니다.')
 const salt=randomBytes(16),iv=randomBytes(12)
 const cipher=createCipheriv('aes-256-gcm',scryptSync(password,salt,32),iv)
 cipher.setAAD(Buffer.from(format))
 const body=Buffer.concat([cipher.update(plain),cipher.final()])
 return format+'.'+Buffer.concat([salt,iv,cipher.getAuthTag(),body]).toString('base64')
}
function decode(file,password){
 check(typeof file==='string'&&file.startsWith(format+'.')&&file.length<max*4/3+128,'셋톡 관리대장 백업 파일을 선택하세요. CSV는 표 가져오기를 사용하세요.')
 const raw=file.slice(format.length+1),b=Buffer.from(raw,'base64')
 check(b.length>44&&b.toString('base64')===raw)
 try{
  const decipher=createDecipheriv('aes-256-gcm',scryptSync(password,b.subarray(0,16),32),b.subarray(16,28))
  decipher.setAAD(Buffer.from(format))
  decipher.setAuthTag(b.subarray(28,44))
  return JSON.parse(Buffer.concat([decipher.update(b.subarray(44)),decipher.final()]).toString('utf8'))
 }catch{throw Error('비밀번호가 다르거나 백업이 손상됐습니다.')}
}
const list=(db,table,office)=>db.prepare('SELECT '+tables[table]+' FROM '+table+
 (table.includes('.')?' WHERE office=?':'')+' ORDER BY rowid').all(...(table.includes('.')?[office]:[]))
function inspect(data,office){
 check(data.format===format&&data.office===office,'이 사무실의 관리대장 백업을 선택하세요.')
 const rows=data.tables
 for(const [name,cols] of Object.entries(tables)){
  check(Array.isArray(rows[name]))
  for(const r of rows[name]){
   check(Object.keys(r).join(',')===cols)
   if(name.includes('.'))check(r.office===office)
   if('app' in r)check(Object.hasOwn(templates,r.app))
  }
 }
 const ids=new Set(),events=new Map(),last=new Map()
 for(const r of rows.ledger){
  check(validId(r.id)&&!ids.has(r.id)&&[0,1].includes(r.deleted))
  ids.add(r.id)
  validate([r.person,r.topic,r.day,r.time,String(r.amount),r.status],templates[r.app])
 }
 for(const r of rows.extra_values){
  const values=JSON.parse(r.body)
  check(ids.has(r.row_id)&&values&&Object.values(values).every(x=>typeof x==='string'&&x.length<=120))
 }
 const widths=new Map()
 for(const r of rows.shapes){
  const fields=JSON.parse(r.extras)
  check(Array.isArray(fields)&&fields.length<=10&&new Set(fields).size===fields.length&&fields.every(x=>typeof x==='string'&&/^[가-힣a-zA-Z0-9 ]{1,20}$/.test(x)&&!Object.hasOwn(Object.prototype,x)))
  widths.set(r.app,6+fields.length)
 }
 for(const r of rows.views){
  const cols=JSON.parse(r.cols)
  check(Array.isArray(cols)&&cols.length&&new Set(cols).size===cols.length&&cols.every(i=>Number.isInteger(i)&&i>=0&&i<(widths.get(r.app)||6)))
 }
 for(const e of rows.events){
  check(validId(e.id)&&!events.has(e.id)&&e.rev===(last.get(e.app)||0)+1&&[0,1].includes(e.sent))
  const body=JSON.parse(e.body)
  check(Array.isArray(body)&&body.length&&body.every(x=>x.id?ids.has(x.id):Array.isArray(x.columns||x.extras)))
  last.set(e.app,e.rev);events.set(e.id,e)
 }
 const received=new Set()
 for(const r of [...rows['board0.ledger_receipts'],...rows['recovery.app_receipts']]){
  const id=r.event||r.event_id,e=events.get(id)
  check(e&&e.app===r.app&&e.rev===r.rev)
  received.add(id)
 }
 for(const e of events.values())check(!e.sent||received.has(e.id),'처리된 사건의 수신 기록이 누락됐습니다.')
 const links=rows['board0.ledger_links']
 check(Array.isArray(data.cards)&&data.cards.length===links.length&&links.length<=3)
 for(const l of links){
  const c=data.cards.find(c=>c.id===l.card)
  check(c&&validId(c.id)&&c.ledger?.app===l.app&&Number.isSafeInteger(l.rev)&&l.rev<=(last.get(l.app)||0)&&Number.isSafeInteger(c.ledger.rev)&&c.ledger.rev>0&&c.ledger.rev<=l.rev)
  check(['todo','doing','review','approve','done'].includes(c.stage)&&typeof c.text==='string'&&typeof c.project==='string'&&Number.isSafeInteger(c.version))
 }
 return {rows:rows.ledger.filter(r=>!r.deleted).length,events:events.size,pending:rows.events.filter(e=>!e.sent).length,cards:links.length}
}
export function ledgerBackup(env,{op,password,file,confirmation}){
 check(['backup','inspect','restore'].includes(op))
 check(typeof password==='string'&&password.trim().length>=10&&password.length<=128,'백업 비밀번호는 10~128자로 입력하세요.')
 const office=env.officeKey,desk=env.DB.officeDesk
 check(desk?.orderPath,'비서실이 준비된 뒤 다시 시도하세요.')
 const incoming=op==='backup'?null:decode(file,password)
 const summary=incoming&&inspect(incoming,office)
 const hash=incoming&&digest(file)
 let token
 const db=new DatabaseSync(path.join(env.dir,'miniapps.sqlite'))
 try{
  initLedger(db)
  db.exec('CREATE TABLE IF NOT EXISTS restored_ledgers(office TEXT,hash TEXT,PRIMARY KEY(office,hash))')
  attachStores(db,env.dir,desk.orderPath)
  if(op==='restore')token=prepareRestore(db,office,hash)
  db.exec('BEGIN IMMEDIATE')
  if(token)check(db.prepare('SELECT token FROM ledger_restore_intent WHERE office=?').get(office)?.token===token,'다른 창에서 복원이 중단되었습니다.')
  const row=db.prepare('SELECT data,rev FROM board0.offices WHERE id=?').get(office)
  const s=row?JSON.parse(row.data):{team:[],invites:[],jobs:[],log:[],notes:[],...env.ledger.initial}
  const cards=s.cards||[]
  if(op==='backup'){
   const snapshot=Object.fromEntries(Object.keys(tables).map(name=>[name,list(db,name,office)]))
   // Completed cards may have been explicitly deleted. Never recreate a dangling link.
   const links=snapshot['board0.ledger_links']=snapshot['board0.ledger_links'].filter(l=>cards.some(c=>c.id===l.card))
   const linked=cards.filter(c=>links.some(l=>l.card===c.id))
   const data={format,office,tables:snapshot,cards:linked,history:desk.exportCards(linked)}
   db.exec('COMMIT')
   return {...inspect(data,office),file:encode(data,password)}
  }
  if(db.prepare('SELECT 1 FROM restored_ledgers WHERE office=? AND hash=?').get(office,hash))return {duplicate:true}
  if(op==='restore')check(hash===confirmation,'미리 본 파일을 다시 선택하세요.')
  check(!db.prepare('SELECT 1 FROM previews WHERE expires>?').get(Date.now()),'열린 변경 미리보기를 먼저 처리하세요.')
  for(const name of Object.keys(tables))check(!list(db,name,office).length,'기존 관리대장과 수신 기록을 보호하기 위해 빈 대장에만 복원합니다.')
  check(!cards.some(c=>c.ledger||incoming.cards.some(x=>x.id===c.id)),'기존 업무 카드 또는 연결과 충돌합니다. 기존 결과를 유지했습니다.')
  check(cards.length+incoming.cards.length<=60,'보드의 빈 자리가 부족합니다.')
  if(op==='inspect')return {...summary,confirmation:hash}
  for(const [name,cols] of Object.entries(tables)){
   const fields=cols.split(',')
   const insert=db.prepare('INSERT INTO '+name+'('+cols+') VALUES('+fields.map(()=>'?')+')')
   for(const r of incoming.tables[name])insert.run(...fields.map(k=>r[k]))
  }
  if(incoming.cards.length){
   desk.restoreCards(db,{...s,cards:incoming.cards},incoming.history)
   s.cards=[...incoming.cards,...cards]
   const body=JSON.stringify(s)
   check(Buffer.byteLength(body)<=officeLimit&&saveOffice(db,'board0.',office,body,row?.rev).changes,'사무실 용량 또는 상태를 확인하세요.')
  }
  db.prepare('INSERT INTO restored_ledgers VALUES(?,?)').run(office,hash)
  markRestore(db,office,token,row,incoming.cards)
  db.exec('COMMIT')
  env.notify()
  return summary
 }catch(e){
  if((e.errcode&255)===13)throw Error('저장 공간이 부족합니다. 공간을 확보하고 셋톡을 다시 연 뒤 복원을 재시도하세요.')
  throw e
 }finally{
  try{
   if(db.isTransaction)db.exec('ROLLBACK')
   if(token)reconcile(db,office)
  }finally{db.close()}
 }
}
