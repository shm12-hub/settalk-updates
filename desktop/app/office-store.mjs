import {isDeepStrictEqual} from 'node:util'
import path from 'node:path'
import fs from 'node:fs'
import {snapshotTo} from './snapshots.mjs'

// Preserve the JSON read contract used by the worker, exports and attached board transactions.
const lists={log:'messages',cards:'cards',jobs:'jobs',events:'events',memories:'memories',huddle:'meetings'}
const entries=Object.entries(lists)
const aggregate=(table,body='x.body')=>"(SELECT json_group_array(json("+body+") ORDER BY x.pos) FROM "+table+" x WHERE x.office=h.id)"
const job="CASE WHEN json_type(x.body,'$.events')='array' THEN json_set(x.body,'$.events',json((SELECT json_group_array(json(e.body) ORDER BY e.pos) FROM job_events e WHERE e.office=x.office AND e.parent=x.pos))) ELSE x.body END"
const view=entries.reduce((sql,[field,table])=>"json_patch("+sql+",CASE WHEN json_type(h.data,'$."+field+"')='array' THEN json_object('"+field+"',json("+aggregate(table,table==='jobs'?job:undefined)+")) ELSE '{}' END)",'h.data')

export function initOffice(db,dir){
 const type=db.prepare("SELECT type FROM sqlite_master WHERE name='offices'").get()?.type
 if(type==='view')return
 const rows=type?db.prepare('SELECT * FROM offices').all():[]
 if(rows.length){
  const file=path.join(dir,'before-6.3-office.sqlite')
  if(!fs.existsSync(file))snapshotTo(db,file)
 }
 db.exec('BEGIN IMMEDIATE')
 try{
  if(type)db.exec('ALTER TABLE offices RENAME TO legacy_offices')
  db.exec('CREATE TABLE office_header(id TEXT PRIMARY KEY,rev INTEGER,data TEXT NOT NULL)')
  for(const [,table] of entries)db.exec('CREATE TABLE '+table+'(office TEXT,pos INTEGER,body TEXT NOT NULL,PRIMARY KEY(office,pos)) WITHOUT ROWID')
  db.exec('CREATE TABLE job_events(office TEXT,parent INTEGER,pos INTEGER,body TEXT NOT NULL,PRIMARY KEY(office,parent,pos)) WITHOUT ROWID')
  db.exec('CREATE VIEW offices AS SELECT h.id,h.rev,'+view+' AS data FROM office_header h')
  for(const row of rows){
   saveOffice(db,'',row.id,row.data,null,row.rev)
   const next=db.prepare('SELECT * FROM offices WHERE id=?').get(row.id)
   if(next.rev!==row.rev||!isDeepStrictEqual(JSON.parse(row.data),JSON.parse(next.data)))throw Error('기존 사무실 기록과 전환 결과가 다릅니다.')
  }
  if(type)db.exec('DROP TABLE legacy_offices')
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
}

// A savepoint composes with receipt deduplication and the secretary's cross-DB transaction.
export function saveOffice(db,prefix,id,json,expected,revision){
 if(!['','board0.','board1.'].includes(prefix))throw Error('저장소 범위 오류')
 const data=JSON.parse(json),rows={}
 for(const [field,table] of entries){
  rows[table]=Array.isArray(data[field])?data[field]:[]
  if(Array.isArray(data[field]))data[field]=[]
 }
 const header=JSON.stringify(data)
 db.exec('SAVEPOINT office_write')
 try{
  const table=prefix+'office_header'
  const result=revision!=null?db.prepare('INSERT OR REPLACE INTO '+table+' VALUES(?,?,?)').run(id,revision,header):
   expected==null?db.prepare('INSERT OR IGNORE INTO '+table+' VALUES(?,1,?)').run(id,header):
   db.prepare('UPDATE '+table+' SET rev=rev+1,data=? WHERE id=? AND rev=?').run(header,id,expected)
  if(result.changes){
   for(const [name,list] of Object.entries(rows)){
    const t=prefix+name
    db.prepare('DELETE FROM '+t+' WHERE office=? AND pos>=?').run(id,list.length)
    const put=db.prepare('INSERT INTO '+t+' VALUES(?,?,?) ON CONFLICT(office,pos) DO UPDATE SET body=excluded.body WHERE body!=excluded.body')
    list.forEach((row,i)=>put.run(id,i,JSON.stringify(name==='jobs'&&Array.isArray(row?.events)?{...row,events:[]}:row)))
   }
   const events=prefix+'job_events'
   db.prepare('DELETE FROM '+events+' WHERE office=? AND parent>=?').run(id,rows.jobs.length)
   const trim=db.prepare('DELETE FROM '+events+' WHERE office=? AND parent=? AND pos>=?')
   const put=db.prepare('INSERT INTO '+events+' VALUES(?,?,?,?) ON CONFLICT(office,parent,pos) DO UPDATE SET body=excluded.body WHERE body!=excluded.body')
   rows.jobs.forEach((row,i)=>{
    const history=Array.isArray(row?.events)?row.events:[]
    trim.run(id,i,history.length)
    history.forEach((event,n)=>put.run(id,i,n,JSON.stringify(event)))
   })
  }
  db.exec('RELEASE office_write')
  return result
 }catch(e){
  // SQLITE_FULL can roll back the entire transaction, including this savepoint.
  if(db.isTransaction)db.exec('ROLLBACK TO office_write; RELEASE office_write')
  throw e
 }
}

// Search only the current office's visible records. Replace the index when the revision changes.
const searchRevisions=new WeakMap()
export function officeSearch(db,space,records,term,revision){
 const query=String(term||'').trim().slice(0,100)
 if(!query)return []
 const cols='kind,space,ref_id,title,body,updated_at'
 let fts=true
 try{db.exec('CREATE VIRTUAL TABLE IF NOT EXISTS temp.search_index USING fts5(kind UNINDEXED,space UNINDEXED,ref_id UNINDEXED,title,body,updated_at UNINDEXED,tokenize="trigram")')}
 catch{fts=false;db.exec('CREATE TEMP TABLE IF NOT EXISTS search_index('+cols+')')}
 const cache=searchRevisions.get(db)||new Map()
 if(revision===undefined||cache.get(space)!==revision){
 db.exec('BEGIN IMMEDIATE')
 try{
  db.prepare('DELETE FROM search_index WHERE space=?').run(space)
  const put=db.prepare('INSERT INTO search_index VALUES(?,?,?,?,?,?)')
  for(const r of typeof records==='function'?records():records)put.run(r.kind,space,String(r.id??''),String(r.title||'').slice(0,180),String(r.body||'').slice(0,32000),Number(r.at)||0)
  db.exec('COMMIT')
 }catch(e){db.exec('ROLLBACK');throw e}
 cache.set(space,revision);searchRevisions.set(db,cache)
 }
 const match=fts&&[...query].length>=3
 return db.prepare('SELECT '+cols+' FROM search_index WHERE space=? AND '+(match?'search_index MATCH ?':"title||char(10)||body LIKE ? ESCAPE '\\'")+' ORDER BY updated_at DESC LIMIT 20').all(space,match?'"'+query.replaceAll('"','""')+'"':'%'+query.replace(/[\\%_]/g,'\\$&')+'%')
}
