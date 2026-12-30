import {miniapp,tableText} from '../desktop/app/miniapp-store.mjs'
import {verifyBackup,extraDatabases} from '../desktop/app/update-backups.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const home=fs.mkdtempSync(path.join(os.tmpdir(),'apps-')),other=path.join(home,'development')
fs.mkdirSync(other)
const events=new Set()
try{
 for(const [app,state] of [['volunteer','완료'],['content','게시'],['issue','해결']]){
  const call=(d,fn=e=>events.add(e.id))=>miniapp(home,{app,...d},fn)
  const read=()=>call({op:'list'})
  const preview=d=>call({op:'preview',rev:read().rev,...d})
  const save=({id})=>call({op:'commit',id})
  const row=['001','가','2026-12-03','09:00','90',state]
  const raw=[row,['001','나','2026-12-08','09:00','60',state],['002','가','2026-12-03','09:00','120',state],['003','나','2026-12-08','09:00','60',read().templates[app].states[2]]].map(a=>a.join('\t')).join('\n')
  const draft=preview({raw}),stale=preview({values:row})
  assert.equal(read().rows.length,0)
  assert.throws(()=>miniapp(other,{app,op:'commit',id:draft.id}))
  assert(call({op:'commit',id:draft.id},()=>{throw Error('interrupted')}).pending)
  save(draft);assert(events.has(draft.id));assert.throws(()=>save(stale))
  const v=read()
  assert.deepEqual({...v.stats},{people:2,count:3,total:270})
  assert.equal(v.evidence.length,3)
  assert.throws(()=>preview({raw}),/데이터 1행: 기존 기록과/)
  const synthetic=['private-person','private-topic','2026-12-09','10:15','30',state]
  const batch=[read().templates[app].headers,synthetic,synthetic].map(a=>a.join('\t')).join('\n')
  assert.throws(()=>preview({raw:batch}),e=>/데이터 2행: 붙여넣은 데이터 1행과/.test(e.message)&&e.message.includes('2026-12-09 10:15')&&!e.message.includes('private-'))
  assert.throws(()=>preview({raw:[synthetic,row].map(a=>a.join('\t')).join('\n')}),/데이터 2행: 기존 기록과/)
  assert.equal(read().rev,v.rev);assert.equal(read().rows.length,4)
  save(preview({columns:[1,2]}))
  const first=v.rows[0]
  save(preview({row:first.id,remove:true}))
  assert.equal(read().rows.length,3)
  const h=read().history[0]
  save(preview({restore:h.id,index:h.index}))
  save(preview({columns:read().history.find(x=>x.columns).columns}))
  assert.equal(read().rows.length,4)
  assert.equal(read().columns.length,6)
  const original=read().columns
  save(preview({extras:['자격증']}))
  const additional=Array.from({length:10},(_,i)=>['id'+i,'교실','2027-01-04','12:00','60',state,'자격'+i].join('\t')).join('\n')
  save(preview({raw:additional}))
  save(preview({columns:original}))
  const january=()=>call({op:'list',month:'2027-01'}).rows
  assert.equal(january().length,10)
  assert(january().every(r=>r.values[6].startsWith('자격')))
  save(preview({extras:[]}))
  save(preview({extras:['자격증']}))
  assert(january().every(r=>r.values[6].startsWith('자격')))
  assert.deepEqual(read().columns,original)
  save(preview({columns:[0,2]}))
  save(preview({extras:['자격증','메모']}))
  assert.deepEqual(read().columns,[0,2,7])
  save(preview({extras:['메모','자격증']}))
  assert.deepEqual(read().columns,[0,2,6])
  assert.equal(miniapp(other,{app,op:'list'}).rows.length,0)
 }
 assert.deepEqual(tableText('"a,b","c""d"'),[['a,b','c"d']])
 assert.equal(extraDatabases(home).length,2)
 const dir=fs.mkdtempSync(path.join(home,'before-update-'))
 assert.equal(verifyBackup(home,dir),dir)
 console.log('PASS three ledgers, source rows, preview, duplicate, stale, outbox, restore, isolation, backup')
}finally{fs.rmSync(home,{recursive:true,force:true})}
