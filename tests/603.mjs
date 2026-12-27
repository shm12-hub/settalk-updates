import assert from 'node:assert/strict'
import pc from '../desktop/app/pc.cjs'
import {liveRows} from '../desktop/app/server.mjs'
import fs from 'node:fs'
for(const [read,event] of [[pc.codexText,{type:'item.completed',item:{type:'agent_message',text:'ok'}}],[pc.googleText,{event:'result',result:{status:'SUCCESS',response:'ok'}}]]){
 const raw='update available\r\nnull\n[]\n{not JSON}\n'
 assert.equal(read(raw+JSON.stringify(event)+'\nwarning'),'ok')
 assert.throws(()=>read(raw))
}
assert.throws(()=>pc.codexText('warning\n{"type":"turn.failed"}'))
console.log('PASS mixed stdout, null events and missing result')
const task=space=>({space,goal:'work',result:'result-'+space,history:[]})
const desk={jobs:[{id:'shared',spaces:[0,1],goal:'shared',tasks:[task(0),task(1)]},{id:'dev',spaces:[1],tasks:[task(1)]}]}
for(const space of [0,1]){
 const rows=liveRows(desk,space)
 assert.equal(rows.length,1+space)
 assert.equal(rows[0].shared,true)
 assert.deepEqual(rows[0].tasks.map(t=>t.result),['result-'+space])
}
const team={running:true,id:'t',round:1,phase:'draft',members:[{name:'member',id:'a'}]}
const code={id:'c',goal:'code',stages:['검토'],tasks:[{name:'worker',task:'edit',state:'작업 중'}]}
const rows=liveRows(desk,1,team,code,[{channel:'프로젝트',name:'worker'},{channel:'토론',name:'speaker'}])
assert.deepEqual(rows.slice(0,3).map(r=>r.kind),['team','project','call'])
assert.equal(rows[1].tasks[1].worker,'worker')
assert.equal(rows[2].tasks[0].worker,'speaker')
assert(!liveRows(desk,0,null,code).some(r=>r.kind==='project'))
console.log('PASS live joint task visibility, separate results, team, project and discussion')
const source=fs.readFileSync(new URL('../desktop/app/public/workspace.js',import.meta.url),'utf8')
assert.ok(source.includes("primary.add('셋톡 완전히 종료')"))
