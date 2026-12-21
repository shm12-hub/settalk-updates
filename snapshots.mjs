import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'

// Publish a snapshot only after SQLite has closed and checked the copy.
export function snapshotTo(db,dest){
 const temp=dest+'.'+randomUUID()+'.partial'
 try{
  db.prepare('VACUUM INTO ?').run(temp)
  const copy=new DatabaseSync(temp,{readOnly:true})
  try{
   if(copy.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('백업 검사 실패')
  }finally{copy.close()}
  fs.renameSync(temp,dest)
 }finally{
  for(const suffix of ['','-shm','-wal','-journal'])fs.rmSync(temp+suffix,{force:true})
 }
}
