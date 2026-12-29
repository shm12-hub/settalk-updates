import {randomUUID} from 'node:crypto'
import {attempts} from './attempts.mjs'
export function usageMetrics(db){
 db.exec('CREATE TABLE IF NOT EXISTS usage_metrics(id TEXT PRIMARY KEY,at INTEGER,space INTEGER,staff_id TEXT,provider TEXT,model TEXT,input_tokens INTEGER,output_tokens INTEGER,duration_ms INTEGER,qa_verdict INTEGER,estimated INTEGER)')
 const insert=db.prepare('INSERT OR IGNORE INTO usage_metrics(id,at,space,staff_id,provider,model,input_tokens,output_tokens,duration_ms,qa_verdict,estimated) VALUES(?,?,?,?,?,?,?,?,?,?,?)')
 const api={
  record({id=randomUUID(),space,staff,provider='',model='',input='',output='',started,qa=null,tokens}){
   const measured=Number.isSafeInteger(tokens?.prompt_tokens)&&Number.isSafeInteger(tokens?.completion_tokens)
   const at=Date.now()
   insert.run(id,at,space,staff,provider,model,measured?tokens.prompt_tokens:Math.ceil(input.length/3),measured?tokens.completion_tokens:Math.ceil(output.length/3),Math.max(0,at-(started||at)),qa,Number(!measured))
  },
  list(space,days=7){
   return db.prepare('SELECT staff_id,provider,model,estimated,count(*) calls,sum(input_tokens) input,sum(output_tokens) output,round(avg(duration_ms)) ms,round(avg(qa_verdict)*100) qa FROM usage_metrics WHERE space=? AND at>=? GROUP BY staff_id,provider,model,estimated ORDER BY calls DESC').all(space,Date.now()-(days===30?30:7)*86400000)
  }
 }
 return Object.assign(api,attempts(db,api.record))
}
export function routeTier(staff,goal){
 const light=/요약|분류|정리/.test(goal)&&!/코드|개발|검수|설계|QA/i.test(goal)
 const score=a=>Number(/ollama|studio|mini|flash|haiku/i.test(a.provider+' '+a.model))*(light?1:-1)
 return staff.filter(a=>a.online&&!a.busy&&a.model).sort((a,b)=>score(b)-score(a))[0]?.id
}
