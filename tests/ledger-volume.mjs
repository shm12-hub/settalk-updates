// Optional high-volume check. Uses only temporary synthetic profiles.
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {storage} from '../desktop/app/server.mjs'
import {secretary} from '../desktop/app/secretary.mjs'
import {initLedger} from '../desktop/app/miniapp-store.mjs'
import {ledgerBackup} from '../desktop/app/ledger-backup.mjs'
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ledger-volume-'))
const a=storage(path.join(root,'a')),b=storage(path.join(root,'b'))
const desks=[a,b].map(x=>secretary(x,null))
for(const d of desks)d.freeze()
const run=(env,op,extra={})=>ledgerBackup(env,{op,password:'temporary-synthetic-only',...extra})
const db=new DatabaseSync(path.join(a.dir,'miniapps.sqlite'))
try{
 initLedger(db)
 const insert=db.prepare('INSERT INTO ledger VALUES(?,?,?,?,?,?,?,?,0)')
 const event=db.prepare('INSERT INTO events VALUES(?,?,?,?,0)')
 let count=0,rev=0
 function append(batches){
  db.exec('BEGIN IMMEDIATE')
  for(let k=0;k<batches;k++){
   const changes=[]
   for(let j=0;j<500;j++){
    const id=randomUUID()
    const after=[String(++count),'합'.repeat(120),'2026-12-30','09:00','31','완료']
    insert.run('volunteer',id,...after)
    changes.push({id,before:null,after,fields:[]})
   }
   event.run(randomUUID(),'volunteer',++rev,JSON.stringify(changes))
  }
  db.exec('COMMIT')
 }
 append(46)
 const {file,rows}=run(a,'backup')
 assert.equal(rows,count)
 const bytes=Buffer.from(file.split('.')[1],'base64').length-44
 console.log({bytes,rows,encrypted:Buffer.byteLength(file)})
 assert(bytes>20*1024**2&&bytes<=24*1024**2)
 const {confirmation}=run(b,'inspect',{file})
 assert.equal(run(b,'restore',{file,confirmation}).rows,count)
 assert(run(b,'inspect',{file}).duplicate)
 append(10)
 assert.throws(()=>run(a,'backup'),/24 MiB/)
 console.log('PASS large synthetic backup, restore, repeated import and oversize rejection')
}finally{
 db.close()
 for(const d of desks)d.close()
 a.close();b.close();fs.rmSync(root,{recursive:true,force:true,maxRetries:5})
}
