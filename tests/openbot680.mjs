import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {compileCron,documentEvent,pollRepo} from '../desktop/app/triggers.mjs'
import {bridgeVault} from '../desktop/app/session-store.mjs'
import {receive,decisionKey} from '../desktop/app/bridges/telegram.mjs'
import {bridge} from '../desktop/app/bridges/index.mjs'
import {webhookURL} from '../desktop/app/bridges/webhook.mjs'
import {normalize} from '../desktop/app/mcp.mjs'
import {skillFile} from '../desktop/app/skills.mjs'
import {usageMetrics,routeTier} from '../desktop/app/usage-metrics.mjs'
import {approvedComment} from '../desktop/app/review-pr.mjs'
import {assistantTools} from '../desktop/app/assistant-tools.mjs'
const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'openbot-')))
const db=new DatabaseSync(':memory:')
try{
 const config={kind:'telegram',chat:'23',scope:0,since:0,commands:true,token:'123:'+('x'.repeat(32))}
 const file=path.join(dir,'secret')
 const vault=bridgeVault(file,process.platform==='win32'?undefined:b=>Buffer.from(b).reverse())
 vault.save(config);assert.deepEqual(vault.load(),config)
 assert(!fs.readFileSync(file).includes(config.token));vault.remove();assert.equal(vault.load(),null)
 assert.throws(()=>bridgeVault(file,b=>b).save(config))
 const job={id:'job',rev:1,spaces:[0],tasks:[{phase:5,result:'output'}],status:'결과 확인',goal:'private data'}
 const message={chat:{type:'private',id:23},date:Math.floor(Date.now()/1000),from:{id:23}}
 const item={update_id:1,callback_query:{from:message.from,message,data:'accept:'+decisionKey(job)}}
 assert.equal(receive(config,item,[job]).decision.op,'accept')
 assert.equal(receive({...config,chat:'44'},item,[job]),undefined)
 assert.equal(receive(config,item,[{...job,rev:2}]),undefined)
 assert.equal(receive(config,item,[job],Date.now()+601000),undefined)
 assert.equal(receive(config,item,[{...job,spaces:[1]}]),undefined)
 assert.equal(receive(config,{message:{...message,text:'/task hello'},update_id:2},[]).goal,'hello')
 const receipts=new Set()
 let n=0
 const desk={command:()=>({jobs:[job],skills:{items:[]}}),decisionSeen:id=>receipts.has(id),decide:id=>{n++;receipts.add(id)}}
 const bot=bridge(config,desk,()=>assert.fail(),async(url,opts)=>{
  assert(!opts.body.includes(job.goal))
  return Response.json({ok:true,result:url.endsWith('/getUpdates')?[item,item]:true})
 })
 try{await new Promise(resolve=>setTimeout(resolve,100));assert.equal(n,1)}finally{bot.stop()}
 assert.throws(()=>webhookURL('discord','https://example.org/x'))
 const now=+new Date(2026,11,28,8,59)
 assert.equal(compileCron('0 9 * * 1-5')(now),now+60000)
 assert.throws(()=>compileCron('*/5 * * * *'))
 assert.throws(()=>compileCron('0,59 * * * *'))
 assert.throws(()=>compileCron('0 0 30 2 *')(now))
 fs.writeFileSync(path.join(dir,'a.md'),'body')
 fs.writeFileSync(path.join(dir,'b.txt'),'body')
 assert.equal(documentEvent(dir,'a.md').key,documentEvent(dir,'b.txt').key)
 assert(!documentEvent(dir,'../a.md'))
 const seen=new Set(),events=[],cache={}
 let calls=0
 const request=async(url,opts)=>{
  calls++
  if(calls>2)assert.equal(opts.headers['If-None-Match'],'etag')
  return Response.json(url.includes('issues')?[{id:1,number:1},...calls>2?[{id:2,number:2,pull_request:{}}]:[]]:{workflow_runs:[]},{headers:{etag:'etag'}})
 }
 for(const time of [now,now+1,now+300000,now+600000])await pollRepo('test/repo',cache,e=>{if(!e.initial&&!seen.has(e.key))events.push(e);seen.add(e.key)},request,time)
 assert.equal(calls,6);assert.equal(events.length,1)
 const skill={name:'요약',criteria:'간결하게',method:'x'.repeat(16384)}
 skillFile(dir,'summary',skill)
 assert.deepEqual(skillFile(dir,'summary'),skill)
 assert.throws(()=>skillFile(dir,'../summary'))
 assert.throws(()=>skillFile(dir,'summary',skill))
 fs.symlinkSync(path.join(dir,'summary'),path.join(dir,'alias'),'junction')
 assert.throws(()=>skillFile(dir,'alias'))
 assert.throws(()=>normalize({name:'remote',address:'https://mcp.notion.com/mcp?x=1'}))
 assert.equal(normalize({name:'remote',address:'https://mcp.notion.com/mcp'}).enabled,false)
 const metrics=desk.metrics=usageMetrics(db)
 for(const space of [0,1])metrics.record({staff:'test',space,input:'hello',qa:1,tokens:space?{prompt_tokens:7,completion_tokens:2}:null})
 assert.equal(metrics.list(0)[0].estimated,1);assert.equal(metrics.list(1)[0].input,7)
 assert.equal(metrics.list(0)[0].calls,1)
 assert.equal(routeTier([{online:true,model:'large',id:'a'},{online:true,model:'mini',id:'b'}],'요약'),'b')
 const tools=assistantTools(dir,desk,0)
 try{
  await assert.rejects(tools.command({op:'report',id:'job'}))
  job.status='확정'
  const report=await tools.command({op:'report',id:'job'})
  assert(report.text.includes('output'))
  await assert.rejects(tools.command({op:'comment',id:'job',confirm:'publish-comment',digest:'invalid'}))
  await approvedComment('https://github.com/test/repo/pull/1',report.text,args=>assert.equal(args.at(-1),report.text))
  assert.equal((await tools.command({op:'view'})).usage.length,1)
 }finally{tools.stop()}
 console.log('PASS 6.8.0 local bridge, cron, event, skills, catalog, metrics and reports',process.platform)
}finally{db.close();fs.rmSync(dir,{recursive:true,force:true,maxRetries:5})}
