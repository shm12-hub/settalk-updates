import {lstatSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import path from 'node:path'
export const templates={
 volunteer:{title:'봉사활동 관리',headers:['봉사자 ID','프로그램','활동일','시작','시간(분)','상태'],states:['완료','예정','취소'],unit:'분',people:'실인원',count:'연인원'},
 content:{title:'콘텐츠 일정',headers:['채널','콘텐츠','게시일','시각','조회수','상태'],states:['게시','예정','취소'],unit:'회',people:'채널',count:'게시 건수'},
 issue:{title:'오류 관리',headers:['프로젝트','항목','등록일','시각','소요(분)','상태'],states:['해결','진행 중','보류'],unit:'분',people:'프로젝트',count:'해결 건수'}
}
function check(value,message='입력 항목을 확인하세요.'){if(!value)throw Error(message)}
export function tableText(raw){
 check(typeof raw==='string'&&raw.length<=300000)
 const s=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
 const sep=s.split('\n',1)[0].includes('\t')?'\t':','
 let row=[],field='',quoted=false,closed=false
 const result=[]
 for(let i=0;i<=s.length;i++){
  const c=s[i]??'\n'
  if(quoted){
   if(c!=='"')field+=c
   else if(s[i+1]==='"'){field+=c;i++}
   else{quoted=false;closed=true}
  }else if(c===sep||c==='\n'){
   row.push(field.trim());field='';closed=false
   if(c==='\n'){if(row.some(Boolean))result.push(row);row=[]}
  }else if(!field&&!closed&&c==='"')quoted=true
  else{check(!closed&&c!=='"','따옴표 위치를 확인하세요.');field+=c}
 }
 check(!quoted,'닫히지 않은 따옴표가 있습니다.')
 return result
}
export function validate(values,t){
 check(Array.isArray(values)&&values.length===6&&values.every(v=>typeof v==='string'&&v.trim()&&v.length<=120&&!/[\0-\x08]/.test(v)))
 const [person,topic,date,time,amount,state]=values.map(v=>v.trim())
 check(/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date),'날짜를 확인하세요.')
 check(/^([01]\d|2[0-3]):[0-5]\d$/.test(time)&&/^\d{1,9}$/.test(amount)&&t.states.includes(state),'시각, 수량 또는 상태를 확인하세요.')
 return [person,topic,date,time,String(Number(amount)),state]
}
export function flushEvents(db,deliver){
 if(!deliver)return
 for(const e of db.prepare('SELECT id,app,rev FROM events WHERE sent=0 ORDER BY rowid LIMIT 100').all()){
  deliver(e)
  db.prepare('UPDATE events SET sent=1 WHERE id=?').run(e.id)
 }
}
export function retryOutbox(dir,deliver){
 const file=path.join(dir,'miniapps.sqlite')
 if(!lstatSync(file,{throwIfNoEntry:false})?.isFile())return
 const db=new DatabaseSync(file,{timeout:50})
 try{flushEvents(db,deliver)}finally{db.close()}
}
export function miniapp(dir,d,deliver,board){
 check(Object.hasOwn(templates,d.app),'관리대장을 선택하세요.')
 const app=d.app
 const db=new DatabaseSync(path.join(dir,'miniapps.sqlite'))
 try{
  initLedger(db)
  db.exec('BEGIN IMMEDIATE')
  const rev=db.prepare('SELECT coalesce(max(rev),0) n FROM events WHERE app=?').get(app).n
  const extras=JSON.parse(db.prepare('SELECT extras FROM shapes WHERE app=?').get(app)?.extras||'[]')
  const t={...templates[app],headers:[...templates[app].headers,...extras]}
  const old=db.prepare('SELECT cols FROM views WHERE app=?').get(app)?.cols||'[0,1,2,3,4,5]'
  const read=id=>db.prepare('SELECT person,topic,day,time,amount,status FROM ledger WHERE app=? AND id=? AND deleted=0').get(app,id)
  const extra=db.prepare('SELECT body FROM extra_values WHERE row_id=?')
  const extraOf=id=>JSON.parse(extra.get(id)?.body||'{}')
  const values=(r,id)=>{const data=id&&extras.length?extraOf(id):{};return [...Object.values(r).map(String),...extras.map(k=>data[k]??'')]}
  const key=a=>JSON.stringify(a.slice(0,4))
  let result
  if(d.op==='link'){
   check(board&&rev>0&&rev===d.rev,'최신 관리대장을 다시 열어 주세요.')
   const event=db.prepare('SELECT id,app,rev FROM events WHERE app=? AND rev=?').get(app,rev)
   db.exec('COMMIT')
   board.receive(event,t.title)
   return {link:board.link(app)}
  }
  if(d.op==='preview'){
   check(d.rev===rev,'기록이 바뀌었습니다. 다시 열어 주세요.')
   const id=randomUUID(),items=[]
   if(d.extras){
    check(Array.isArray(d.extras)&&d.extras.length<=10&&new Set(d.extras).size===d.extras.length)
    check(d.extras.every(k=>typeof k==='string'&&/^[가-힣a-zA-Z0-9 ]{1,20}$/.test(k)&&k===k.trim()&&!Object.hasOwn(Object.prototype,k)&&!templates[app].headers.includes(k)))
    const next=[...templates[app].headers,...d.extras]
    const visible=JSON.parse(old).map(i=>next.indexOf(t.headers[i])).filter(i=>i>=0)
    // Never expose a previously hidden field on schema changes or recovery.
    for(const name of d.extras){
     if(!extras.includes(name)&&!db.prepare("SELECT 1 FROM extra_values v JOIN ledger l ON l.id=v.row_id WHERE l.app=? AND json_type(v.body,?) IS NOT NULL LIMIT 1").get(app,'$."'+name+'"'))visible.push(next.indexOf(name))
    }
    check(visible.length,'기존 열을 하나 이상 표시한 뒤 항목 구성을 변경하세요.')
    items.push({extras:d.extras,beforeExtras:extras,visible})
   }else if(d.columns){
    check(Array.isArray(d.columns)&&d.columns.length&&new Set(d.columns).size===d.columns.length&&d.columns.every(i=>Number.isInteger(i)&&i>=0&&i<t.headers.length))
    items.push({columns:d.columns,beforeColumns:JSON.parse(old)})
   }else{
    let rows=d.raw?tableText(d.raw):[d.values]
    if(JSON.stringify(rows[0])===JSON.stringify(t.headers))rows.shift()
    if(d.restore){
     const past=db.prepare('SELECT body FROM events WHERE app=? AND id=?').get(app,d.restore)
     check(past)
     const item=JSON.parse(past.body)[d.index]
     check(JSON.stringify(item?.fields||[])===JSON.stringify(extras),'당시 항목 구성을 먼저 복원하세요.')
     check(item?.id&&item.before,'복원할 이전 기록이 없습니다.')
     rows=[item.before];d.row=item.id
    }
    check(rows.length&&rows.length<=500&&(!d.row||rows.length===1),'한 번에 1~500행을 입력하세요.')
    const before=d.row?read(d.row):null
    check(!d.row||before||d.restore,'변경할 행을 확인하세요.')
    const used=new Set(db.prepare('SELECT person,topic,day,time FROM ledger WHERE app=? AND deleted=0 AND id<>?').all(app,d.row||'').map(x=>key(values(x))))
    const entered=new Map()
    for(const [index,r] of rows.entries()){
     check(d.remove&&before||Array.isArray(r)&&r.length===t.headers.length&&r.slice(6).every(x=>typeof x==='string'&&x.length<=120),'열 개수와 항목 길이를 확인하세요.')
     const after=d.remove&&before?null:[...validate(r.slice(0,6),t),...r.slice(6)]
     if(after){
      const identity=key(after),number=index+1
      // Never include raw IDs or topics in errors. Numbers refer to nonempty data rows, excluding the header.
      const where=after[2]+' '+after[3]
      check(!used.has(identity),'데이터 '+number+'행: 기존 기록과 ID·항목·날짜·시각이 중복됩니다 ('+where+').')
      check(!entered.has(identity),'데이터 '+number+'행: 붙여넣은 데이터 '+entered.get(identity)+'행과 ID·항목·날짜·시각이 중복됩니다 ('+where+').')
      entered.set(identity,number)
     }
     items.push({id:d.row||randomUUID(),before:before?values(before,d.row):null,after,fields:extras})
    }
   }
   db.prepare('DELETE FROM previews WHERE expires<?').run(Date.now())
   db.prepare('INSERT INTO previews VALUES(?,?,?,?,?)').run(id,app,rev,Date.now()+300000,JSON.stringify(items))
   result={id,items}
  }else if(d.op==='commit'){
   const receipt=db.prepare('SELECT rev FROM events WHERE id=? AND app=?').get(d.id,app)
   if(receipt)result={rev:receipt.rev}
   else{
    const draft=db.prepare('SELECT body FROM previews WHERE id=? AND app=? AND expires>? AND rev=?').get(d.id,app,Date.now(),rev)
    check(draft,'자료가 바뀌었거나 5분이 지났습니다. 다시 확인하세요.')
    const write=db.prepare('INSERT OR REPLACE INTO ledger(app,id,person,topic,day,time,amount,status) VALUES(?,?,?,?,?,?,?,?)')
    for(const item of JSON.parse(draft.body)){
     if(item.extras){
      db.prepare('INSERT OR REPLACE INTO shapes VALUES(?,?)').run(app,JSON.stringify(item.extras))
      db.prepare('INSERT OR REPLACE INTO views VALUES(?,?)').run(app,JSON.stringify(item.visible??JSON.parse(old).filter(i=>i<6)))
     }else if(item.columns)db.prepare('INSERT OR REPLACE INTO views VALUES(?,?)').run(app,JSON.stringify(item.columns))
     else if(item.after){
      write.run(app,item.id,...item.after.slice(0,6))
      if(extras.length){
       const data=extraOf(item.id)
       extras.forEach((name,i)=>data[name]=item.after[6+i])
       db.prepare('INSERT OR REPLACE INTO extra_values VALUES(?,?)').run(item.id,JSON.stringify(data))
      }
     }
     else db.prepare('UPDATE ledger SET deleted=1 WHERE app=? AND id=?').run(app,item.id)
    }
    db.prepare('INSERT INTO events(id,app,rev,body) VALUES(?,?,?,?)').run(d.id,app,rev+1,draft.body)
    db.prepare('DELETE FROM previews WHERE id=?').run(d.id)
    result={rev:rev+1}
   }
  }else{
   check(d.op==='list'&&(!d.month||/^\d{4}-\d\d$/.test(d.month)))
   const month=(d.month||'')+'%'
   const rows=db.prepare('SELECT id,person,topic,day,time,amount,status FROM ledger WHERE app=? AND deleted=0 AND day LIKE ? ORDER BY day DESC,rowid DESC LIMIT 5001').all(app,month)
   check(rows.length<=5000,'월을 선택해 5천 행 이하로 조회하세요.')
   const stats=db.prepare('SELECT count(distinct person) people,count(*) count,coalesce(sum(amount),0) total FROM ledger WHERE app=? AND deleted=0 AND day LIKE ? AND status=?').get(app,month,t.states[0])
   const history=db.prepare('SELECT id,rev,body FROM events WHERE app=? ORDER BY rev DESC LIMIT 20').all(app).flatMap(e=>JSON.parse(e.body).map((x,index)=>({id:e.id,rev:e.rev,index,before:x.before,columns:x.beforeColumns,extras:x.beforeExtras})).filter(x=>x.before||x.columns||x.extras))
   result={rev,extras,templates:{...templates,[app]:t},columns:JSON.parse(old),history,stats,rows:rows.map(({id,...r})=>({id,values:values(r,id)})),evidence:rows.filter(r=>r.status===t.states[0]).map(r=>r.id)}
  }
  db.exec('COMMIT')
  try{flushEvents(db,deliver)}catch{result.pending=true}
  return result
 }finally{db.close()}
}

export function initLedger(db){
  db.exec(`PRAGMA busy_timeout=3000;PRAGMA journal_mode=WAL;
   CREATE TABLE IF NOT EXISTS ledger(app TEXT,id TEXT PRIMARY KEY,person TEXT,topic TEXT,day TEXT,time TEXT,amount INTEGER,status TEXT,deleted INTEGER DEFAULT 0);
   CREATE INDEX IF NOT EXISTS ledger_day ON ledger(app,day);
   CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,app TEXT,rev INTEGER,body TEXT,sent INTEGER DEFAULT 0,UNIQUE(app,rev));
   CREATE INDEX IF NOT EXISTS pending_events ON events(sent) WHERE sent=0;
   CREATE TABLE IF NOT EXISTS previews(id TEXT PRIMARY KEY,app TEXT,rev INTEGER,expires INTEGER,body TEXT);
   CREATE TABLE IF NOT EXISTS shapes(app TEXT PRIMARY KEY,extras TEXT);
   CREATE TABLE IF NOT EXISTS extra_values(row_id TEXT PRIMARY KEY,body TEXT);
   CREATE TABLE IF NOT EXISTS views(app TEXT PRIMARY KEY,cols TEXT);`)
}
