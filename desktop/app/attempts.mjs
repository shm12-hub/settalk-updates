import {randomUUID} from 'node:crypto'
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e10
export function usageOf(t){
 const input=t?.prompt_tokens??t?.input_tokens??t?.promptTokenCount
 const output=t?.completion_tokens??t?.output_tokens??t?.candidatesTokenCount
 const cached=t?.cached_input_tokens??t?.cache_read_input_tokens??t?.prompt_tokens_details?.cached_tokens
 return valid(input)&&valid(output)?{prompt_tokens:input,completion_tokens:output,cached:valid(cached)?cached:null}:null
}
export function attempts(db,legacy){
 db.exec(`CREATE TABLE IF NOT EXISTS job_runs(
 run_id TEXT PRIMARY KEY,office_id TEXT NOT NULL,job_id TEXT NOT NULL,started_at INTEGER NOT NULL,ended_at INTEGER);
 CREATE INDEX IF NOT EXISTS by_job ON job_runs(office_id,job_id,started_at);
 CREATE TABLE IF NOT EXISTS usage_attempts(
 attempt_id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES job_runs(run_id),stage TEXT,attempt_no INTEGER,
 state TEXT,token_source TEXT,input_tokens INTEGER,output_tokens INTEGER,cached_tokens INTEGER,
 resume_requested INTEGER,resume_confirmed INTEGER,started_at INTEGER,ended_at INTEGER,provider TEXT,model TEXT,
 UNIQUE(run_id,stage,attempt_no));`)
 // Each ledger is opened once by the owner process. An interrupted request is never replayed.
 db.exec("UPDATE usage_attempts SET state='unknown' WHERE state='running'")
 function atomic(fn){
  db.exec('SAVEPOINT meter')
  try{const r=fn();db.exec('RELEASE meter');return r}
  catch(e){db.exec('ROLLBACK TO meter; RELEASE meter');throw e}
 }
 function start({id=randomUUID(),office,job=id,run=job,stage='execute',provider='',model='',resume=false,started=Date.now()}){
  if(!office||!job||!run)throw Error('Missing execution scope')
  return atomic(()=>{
   db.prepare('INSERT INTO job_runs(run_id,office_id,job_id,started_at) VALUES(?,?,?,?) ON CONFLICT(run_id) DO NOTHING').run(run,office,job,started)
   if(!db.prepare('UPDATE job_runs SET ended_at=NULL WHERE run_id=? AND office_id=? AND job_id=?').run(run,office,job).changes)throw Error('Execution scope mismatch')
   db.prepare(`INSERT INTO usage_attempts(attempt_id,run_id,stage,attempt_no,state,token_source,resume_requested,resume_confirmed,started_at,provider,model)
    SELECT ?,?,?,count(*)+1,'running','unknown',?,0,?,?,? FROM usage_attempts WHERE run_id=? AND stage=?`).run(id,run,stage,+!!resume,started,provider,model,run,stage)
   return id
  })
 }
 function finish(id,state,{tokens,input,output,confirmed=false,record}={}){
  if(!['success','failed','timeout','canceled','unknown'].includes(state))throw Error('Invalid execution state')
  return atomic(()=>{
   const t=usageOf(tokens),estimate=!t&&state==='success'&&typeof input==='string'&&typeof output==='string',now=Date.now()
   const row=db.prepare(`UPDATE usage_attempts SET state=?,token_source=?,input_tokens=?,output_tokens=?,cached_tokens=?,resume_confirmed=resume_requested*?,ended_at=?
    WHERE attempt_id=? AND state='running' RETURNING run_id,started_at`).get(state,t?'provider':estimate?'estimated':'unknown',t?.prompt_tokens??(estimate?Math.ceil(input.length/3):null),t?.completion_tokens??(estimate?Math.ceil(output.length/3):null),t?.cached??null,+!!confirmed,now,id)
   if(!row)return false
   if(state==='success'&&record)legacy({...record,id,started:row.started_at,input,output,tokens:t})
   db.prepare("UPDATE job_runs SET ended_at=? WHERE run_id=? AND NOT EXISTS (SELECT 1 FROM usage_attempts WHERE run_id=? AND state='running')").run(now,row.run_id,row.run_id)
   return true
  })
 }
 function summaryByJob(office,job){
  return db.prepare(`SELECT stage,state,token_source,count(*) calls,sum(input_tokens) input,sum(output_tokens) output,sum(cached_tokens) cached,
   sum(resume_requested) requested,sum(resume_confirmed) resumed,sum(a.ended_at-a.started_at) call_ms
   FROM usage_attempts a JOIN job_runs USING(run_id) WHERE office_id=? AND job_id=? GROUP BY stage,state,token_source`).all(office,job)
 }
 function exportBenchmark(office,since=0){
  return db.prepare(`SELECT provider,model,state,token_source,count(*) calls,sum(input_tokens) input,sum(output_tokens) output,
   sum(cached_tokens) cached,sum(resume_requested) requested,sum(resume_confirmed) resumed,sum(a.ended_at-a.started_at) call_ms
   FROM usage_attempts a JOIN job_runs USING(run_id) WHERE office_id=? AND a.started_at>=? GROUP BY provider,model,state,token_source`).all(office,since)
 }
 return {start,finish,summaryByJob,exportBenchmark}
}
