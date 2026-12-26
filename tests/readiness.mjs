import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {setTimeout as sleep} from 'node:timers/promises'
import {diagnostics} from '../desktop/app/diagnostics.mjs'
import {findings} from '../desktop/app/maintenance.mjs'
import {controller,validate} from '../desktop/app/project.mjs'
import {reference} from '../desktop/app/integrations.mjs'
import manifest from '../desktop/app/package.json' with {type:'json'}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ready-'))
try{
 const d=diagnostics(dir)
 for(let i=0;i<3;i++)d.record('ui')
 assert.equal(diagnostics(dir).history()[0].count,3)
 for(let i=0;i<16;i++)d.record(i%2?'feed':'backup')
 assert.equal(d.view().events.length,15)
 assert.equal(findings(diagnostics(dir).history()).find(x=>x.name==='화면 동작 오류').count,3)
 const upgraded=diagnostics(dir,'99.0.0')
 assert.equal(findings(upgraded.history()).length,0)
 upgraded.record('ui')
 const recurrence=findings(upgraded.history())[0]
 assert.equal(recurrence.count,1);assert.equal(recurrence.previous,3)
 console.log('PASS prior version errors do not trigger automatic work after upgrade')
 const api=controller(dir,async()=>[{id:'dev',name:'dev',config:{model:'demo'}}],async()=>JSON.stringify({files:[{path:'a.html',content:'<p>new</p>'}]}))
 assert.equal((await api({op:'diagnose'})).version,manifest.version)
 for(const [file,src] of Object.entries({'Main.java':'class Main {','app.py':'def (','a.ts':'const x: =','a.json':'{','a.js':'let =','a.html':'example'})){
  assert.equal((await validate({[file]:src},false)).pass,false,file)
 }
 assert((await validate({'a.ts':'export const msg: string="Hi"'},false)).pass)
 const py=await validate({'a.py':'raise Exception("do not execute")'},false)
 assert(py.pass||py.manual?.length)
 const root=path.join(dir,'src')
 fs.mkdirSync(root);fs.writeFileSync(path.join(root,'a.html'),'old')
 await api({op:'start',names:['a.html'],ids:['dev'],previous:'',goal:'change',root,consent:true,limit:6})
 let j
 for(let i=0;i<80;i++){j=(await api({op:'status'})).job;if(j.status!=='실행 중')break;await sleep(30)}
 assert.equal(j.status,'승인 대기',JSON.stringify(j.events))
 assert.equal(j.rounds.at(-1).pass,false)
 const apply={op:'apply',id:j.id,consent:true}
 await assert.rejects(api(apply),/직접 확인/)
 assert.equal(fs.readFileSync(path.join(root,'a.html'),'utf8'),'old')
 await api({...apply,manualConfirmed:true})
 assert.equal(fs.readFileSync(path.join(root,'a.html'),'utf8'),'<p>new</p>')
 console.log('PASS diagnostics history, restart, manifest, invalid syntax and manual approval gate')
 const pr=await reference({source:'github',link:'https://github.com/org/project/pull/7'},async url=>Response.json(url.includes('/files?')?[{filename:'api.js',status:'modified',additions:4,deletions:2}]:{title:'Fix',head:{ref:'fix',sha:'ab'},base:{ref:'main'},changed_files:1}))
 assert.match(pr.text,/api.js \+4 -2/)
 const link='https://news.samsung.com/kr/example-article?secret=x'
 const mock=async(url,opts)=>{assert(!url.includes('?'));assert.equal(opts.redirect,'error');return new Response('<script>bad()</script><p>Full article content for testing</p>',{headers:{'Content-Type':'text/html'}})}
 const article=await reference({source:'article',link},mock)
 assert(!article.text.includes('bad()')&&article.text.includes('Full article'))
 await assert.rejects(reference({source:'article',link:link.replace('.com/','.com.invalid/')},mock))
 console.log('PASS GitHub PR file summary and restricted article import')
}finally{fs.rmSync(dir,{recursive:true,force:true})}
