import {randomUUID} from 'node:crypto'
import {boardAction} from './worker/board.js'
import {officeLimit} from './worker/limits.js'
import {saveOffice} from './office-store.mjs'

// Only metadata crosses the ledger boundary. Keep receipt and card in office.sqlite.
export function ledgerBoard(db,key,current,notify,development){
 db.exec(`CREATE TABLE IF NOT EXISTS ledger_receipts(
  office TEXT, event TEXT, app TEXT, rev INTEGER, PRIMARY KEY(office,event));
  CREATE TABLE IF NOT EXISTS ledger_links(
  office TEXT, app TEXT, card TEXT, rev INTEGER, PRIMARY KEY(office,app))`)
 const lookup=app=>db.prepare('SELECT card,rev FROM ledger_links WHERE office=? AND app=?').get(key,app)
 function link(app){
  const row=lookup(app)
  if(!row)return null
  const card=JSON.parse(current()?.data||'{}').cards?.find(c=>c.id===row.card&&c.ledger?.app===app)
  return card?row:null
 }
 function receive({id,app,rev},title){
  db.exec('BEGIN IMMEDIATE')
  let changed=false
  try{
   const fresh=db.prepare('INSERT OR IGNORE INTO ledger_receipts VALUES(?,?,?,?)').run(key,id,app,rev).changes
   const prior=lookup(app)
   if(title||fresh&&prior&&rev>prior.rev){
    const row=current()
    const s=row?JSON.parse(row.data):{team:[],invites:[],log:[],jobs:[],...(development?{devOffice:true,title:'개발 사무실'}:{title:'우리 사무실'})}
    let card=s.cards?.find(c=>c.id===prior?.card&&c.ledger?.app===app)
    if(title&&!card){
     boardAction(s,null,{action:'new',requestId:randomUUID(),level:2,project:'관리대장',text:title+' 변경 내역 확인'})
     card=s.cards[0]
     card.ledger={app,rev}
     changed=true
    }else if(card&&rev>card.ledger.rev&&card.stage==='todo'&&!card.run&&!card.result){
     card.ledger.rev=rev
     card.version++
     card.at=Date.now()
     changed=true
    }
    if(card){
     db.prepare('INSERT OR REPLACE INTO ledger_links VALUES(?,?,?,?)').run(key,app,card.id,Math.max(rev,prior?.rev||0))
    }
    if(changed){
     const body=JSON.stringify(s)
     if(Buffer.byteLength(body)>officeLimit||!saveOffice(db,'',key,body,row?.rev).changes)throw Error('업무 보드 저장 공간과 최신 상태를 확인하세요.')
    }
   }
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  if(changed)notify()
 }
 return {link,receive,initial:development?{devOffice:true,title:'개발 사무실'}:{title:'우리 사무실'}}
}
