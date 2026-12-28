import {controller,rootOf} from './project.mjs'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import path from 'node:path'
import fs from 'node:fs'

function overlaps(a,b){
 const inside=(a,b)=>{const rel=path.relative(a,b);return !path.isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+path.sep)}
 return inside(a,b)||inside(b,a)
}
const databases=new Map()
export function projectHub(home,roster,ask,options={}){
 const file=path.resolve(home,'project-sessions.sqlite')
 let connection,closed=false
 function database(fn){
  if(closed)throw Error('종료한 사무실입니다.')
  if(connection)return fn(connection.db)
  if(databases.has(file)){
   connection=databases.get(file);connection.users++
   return fn(connection.db)
  }
  fs.mkdirSync(home,{recursive:true,mode:0o700})
  const db=new DatabaseSync(file)
  try{
   db.exec(`
    PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; PRAGMA synchronous=NORMAL;
    CREATE TABLE IF NOT EXISTS sessions(slot TEXT PRIMARY KEY,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS events(slot TEXT,seq INTEGER,at INTEGER,line TEXT,PRIMARY KEY(slot,seq));
    CREATE TABLE IF NOT EXISTS worktrees(slot TEXT,task INTEGER,branch TEXT,revision TEXT,base TEXT,PRIMARY KEY(slot,task));
   `)
   connection={db,users:1}
   databases.set(file,connection)
  }catch(e){db.close();throw e}
  return fn(db)
 }
 const slots=new Map(),locks=new Map()
 function create(slot){
  const store={
   read:()=>fs.existsSync(file)?database(db=>{
    const row=db.prepare('SELECT body FROM sessions WHERE slot=?').get(slot)
    if(!row)return null
    const job=JSON.parse(row.body)
    if(!job.events){
     const events=db.prepare('SELECT at,line FROM events WHERE slot=? ORDER BY seq').all(slot)
     job.events=events.map(e=>e.line);job.times=events.map(e=>e.at)
    }
    return job
   }):null,
   write:j=>database(db=>{
    const {events=[],times=[],...body}=j
    db.exec('BEGIN IMMEDIATE')
    try{
     const prior=db.prepare("SELECT json_extract(body,'$.id') id FROM sessions WHERE slot=?").get(slot)
     let from=db.prepare('SELECT count(*) n FROM events WHERE slot=?').get(slot).n
     if(prior?.id!==j.id||from>events.length){
      db.prepare('DELETE FROM events WHERE slot=?').run(slot)
      from=0
     }
     db.prepare('INSERT OR REPLACE INTO sessions VALUES(?,?)').run(slot,JSON.stringify(body))
     const insert=db.prepare('INSERT INTO events VALUES(?,?,?,?)')
     for(let i=from;i<events.length;i++)insert.run(slot,i,times[i]??null,events[i])
     db.prepare('DELETE FROM worktrees WHERE slot=?').run(slot)
     const tree=db.prepare('INSERT INTO worktrees VALUES(?,?,?,?,?)')
     const refs=[j.branchInfo,...(j.tasks||[]).map(t=>t.candidate)]
     refs.forEach((ref,i)=>{if(ref?.branch)tree.run(slot,i,ref.branch,ref.commit??null,ref.base??null)})
     db.exec('COMMIT')
    }catch(e){db.exec('ROLLBACK');throw e}
   }),
   legacy:slot==='main'
  }
  const state={}
  state.run=controller(home,roster,ask,{...options,store,observe:j=>{state.job=j;options.notify?.()}})
  slots.set(slot,state)
  return state
 }
 create('main')
 if(fs.existsSync(file))for(const {slot} of database(db=>db.prepare('SELECT slot FROM sessions WHERE slot != \'main\'').all()))create(slot)
 const list=()=>[...slots].flatMap(([slot,{job:j}])=>j?[{slot,goal:j.goal,status:j.status,at:j.at}]:[]).sort((a,b)=>b.at-a.at)
 const dispatch=async d=>{
  if(closed)throw Error("종료한 사무실입니다.")
  if(d.op==='busy')return locks.size>0||(await Promise.all([...slots.values()].map(s=>s.run(d)))).some(Boolean)
  if(d.op==='all-live')return Promise.all(list().map(async({slot})=>({...await slots.get(slot).run({op:'live'}),slot})))
  const fresh=d.slot==='new'
  const slot=fresh?randomUUID():d.slot??(['live','feed'].includes(d.op)?list()[0]?.slot:undefined)??'main'
  if(fresh&&d.op!=='start'){
   if(d.op==='status')return {...await slots.get('main').run(d),job:null,sessions:list()}
   if(!['scan','recommend','folder','diagnose','compare','preview','mcp-save','mcp-list','mcp-tools','mcp-plan','mcp-run'].includes(d.op))throw Error('새 작업을 먼저 시작하세요.')
   return slots.get('main').run(d)
  }
  if(fresh&&slots.size>=32)throw Error('기존 세션에서 새 작업을 시작하세요.')
  const changes=['start','retry','revise','apply','undo','recover','checkpoint','recheck','branch','pr-create'].includes(d.op)
  if(changes){
   const root=rootOf(d.op==='start'?d.root:slots.get(slot)?.job?.root)
   let running=0
   for(const [id,s] of slots){
    const active=['실행 중','반영 중','복구 중'].includes(s.job?.status)
    if(active||locks.has(id))running++
    if(id===slot&&(active||locks.has(id)))throw Error('이미 실행 중입니다.')
    if(id!==slot&&(locks.has(id)&&overlaps(root,locks.get(id))||s.job&&(active||['승인 대기','복구 확인 필요'].includes(s.job.status))&&overlaps(root,s.job.root)))throw Error('같은 폴더의 작업을 먼저 마치세요.')
   }
   if(running>=4)throw Error('한 사무실에서 동시에 네 작업까지 실행할 수 있어요.')
   locks.set(slot,root)
  }
  try{
   const s=fresh?create(slot):slots.get(slot)
   if(!s)throw Error('프로젝트 세션을 다시 선택하세요.')
   const result=await s.run(d)
   if(d.op==='status'||d.op==='start')return {...result,slot,sessions:list()}
   return result
  }finally{
   if(changes)locks.delete(slot)
   if(fresh&&!slots.get(slot)?.job)slots.delete(slot)
  }
 }
 dispatch.close=()=>{
  if(closed)return
  closed=true
  if(connection&&!--connection.users){connection.db.close();databases.delete(file)}
 }
 return dispatch
}
