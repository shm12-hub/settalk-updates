import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {usageMetrics} from '../desktop/app/usage-metrics.mjs'
import {readStream} from '../desktop/app/providers/stream.mjs'
const dir=mkdtempSync(join(tmpdir(),'settalk-metrics-')),file=join(dir,'test.sqlite')
let db=new DatabaseSync(file)
try{
 db.exec('CREATE TABLE usage_metrics(id TEXT PRIMARY KEY,at INTEGER,space INTEGER,staff_id TEXT,provider TEXT,model TEXT,input_tokens INTEGER,output_tokens INTEGER,duration_ms INTEGER,qa_verdict INTEGER,estimated INTEGER)')
 const old=id=>db.prepare("INSERT INTO usage_metrics VALUES(?,?,0,'a','codex','cli',10,2,100,NULL,0)").run(id,Date.now())
 old('before')
 let m=usageMetrics(db)
 const raw={type:'result',result:'ok',usage:{input_tokens:3,output_tokens:2}}
 let tokens
 await readStream([Buffer.from(JSON.stringify(raw))],'claude',{onUsage:v=>tokens=v})
 assert.deepEqual(tokens,raw.usage)
 const id=m.start({office:'one',job:'private',resume:true})
 assert(m.finish(id,'success',{tokens,confirmed:true,record:{space:0,staff:'a'}}))
 assert(!m.finish(id,'failed'))
 for(const state of ['failed','timeout','canceled','success'])m.finish(m.start({office:'one',job:'private'}),state,{input:'a',output:'b'})
 m.start({office:'one',job:'private'})
 db.close();db=new DatabaseSync(file);m=usageMetrics(db)
 old('after')
 assert.equal(m.list(0).reduce((v,r)=>v+r.calls,0),3)
 assert.deepEqual(m.summaryByJob('other','private'),[])
 const rows=m.exportBenchmark('one')
 assert.equal(rows.length,6)
 assert.equal(rows.find(r=>r.token_source==='provider').resumed,1)
 assert.equal(rows.find(r=>r.state==='unknown').input,null)
 assert(!JSON.stringify(rows).includes('private'))
 console.log('PASS file-backed usage migration, restart, deduplication, usage sources, isolation')
}finally{db.close();rmSync(dir,{recursive:true,force:true})}
