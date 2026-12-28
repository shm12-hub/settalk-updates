import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {initOffice,saveOffice} from '../desktop/app/office-store.mjs'
import {storage} from '../desktop/app/server.mjs'
import {office} from '../desktop/app/worker/office.js'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {setImmediate as flush} from 'node:timers/promises'

const dir=fs.mkdtempSync(path.join(os.tmpdir(),'store630-'))
try{
 const db=new DatabaseSync(path.join(dir,'old.sqlite'))
 const data={log:[{text:'가짜 기록\n"😀"'},null],jobs:[{id:1,events:[{n:1},{n:2}]},{id:2}],cards:[null,{id:'c'}],team:[],unknown:{nested:null},memories:[],huddle:[{id:3}]}
 db.exec('CREATE TABLE offices(id TEXT PRIMARY KEY,rev INTEGER,data TEXT)')
 db.prepare('INSERT INTO offices VALUES(?,?,?)').run('old',7,JSON.stringify(data))
 initOffice(db,dir);initOffice(db,dir)
 const read=()=>JSON.parse(db.prepare('SELECT data FROM offices').get().data)
 assert.deepEqual(read(),data)
 const original=new DatabaseSync(path.join(dir,'before-6.3-office.sqlite'),{readOnly:true})
 assert.deepEqual(JSON.parse(original.prepare('SELECT data FROM offices').get().data),data);original.close()
 assert.equal(db.prepare('SELECT count(*) n FROM job_events').get().n,2)
 assert.equal(saveOffice(db,'','old','{}',6).changes,0)
 db.exec('BEGIN IMMEDIATE')
 saveOffice(db,'','old','{"log":[]}',7)
 assert.deepEqual(read(),{log:[]});db.exec('ROLLBACK')
 assert.deepEqual(read(),data)
 db.close()
 console.log('PASS 6.2 migration, snapshot, nullable slots, job events, revision conflict and rollback')
 const main=storage(path.join(dir,'main')),dev=storage(path.join(dir,'dev'),'settalk-development')
 let changes=0
 const stop=main.subscribe(()=>changes++)
 await office(dev.DB,'settalk-development','title',{name:'개발'})
 await flush();assert.equal(changes,0)
 await office(main.DB,'settalk-personal','title',{name:'수익'})
 await flush();assert.equal(changes,1)
 stop();main.notify();await flush();assert.equal(changes,1)
 main.close();dev.close()
 console.log('PASS scoped update signal, unsubscribe and office separation')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
