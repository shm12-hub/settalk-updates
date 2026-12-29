import {storage} from '../desktop/app/server.mjs'
import {miniapp,retryOutbox} from '../desktop/app/miniapp-store.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ledger-test-'))
const home=storage(tmp)
const dev=storage(path.join(tmp,'development'),'settalk-development')
const db=new DatabaseSync(path.join(tmp,'office.sqlite'))
const app='volunteer'
function add(env,rev){
 const call=d=>miniapp(env.dir,{app,...d},env.ledger.receive)
 const draft=call({op:'preview',rev,values:['private'+rev,'secret','2026-12-03','09:00','60','완료']})
 return call({op:'commit',id:draft.id})
}
const link=(env,rev)=>miniapp(env.dir,{op:'link',app,rev},null,env.ledger).link
try{
 add(home,0)
 assert.equal(home.readOffice(),null)
 const first=link(home,1)
 assert.equal(link(home,1).card,first.card)
 assert.equal(home.readOffice().cards.length,1)
 const [c]=home.readOffice().cards
 assert(!c.run&&!c.assignee&&c.stage==='todo')
 assert(!JSON.stringify(c).includes('secret'))
 add(dev,0)
 assert.notEqual(link(dev,1).card,first.card)
 assert(dev.readOffice().devOffice)
 db.exec("CREATE TRIGGER interrupt BEFORE UPDATE ON office_header BEGIN SELECT RAISE(ABORT,'interrupted'); END")
 assert(add(home,1).pending)
 assert.equal(db.prepare('SELECT COUNT(*) n FROM ledger_receipts').get().n,1)
 assert.equal(home.ledger.link(app).rev,1)
 db.exec('DROP TRIGGER interrupt')
 retryOutbox(tmp,home.ledger.receive)
 assert.equal(home.ledger.link(app).rev,2)
 assert.equal(home.readOffice().cards[0].version,2)
 assert.throws(()=>link(home,1))
 assert.equal(dev.ledger.link(app).rev,1)
 const row=db.prepare('SELECT * FROM offices').get()
 const existing=JSON.parse(row.data)
 Object.assign(existing.cards[0],{stage:'done',result:'approved'})
 home.DB.prepare('UPDATE offices SET data=?,rev=rev+1 WHERE id=? AND rev=?').bind(JSON.stringify(existing),home.officeKey,row.rev).run()
 add(home,2)
 assert.deepEqual(home.readOffice().cards,existing.cards)
 assert.equal(home.ledger.link(app).rev,3)
 console.log('PASS explicit ledger card, retry rollback, stale link, replay, isolation, no row copy, final result preservation')
}finally{db.close();home.close();dev.close();fs.rmSync(tmp,{recursive:true,force:true})}
