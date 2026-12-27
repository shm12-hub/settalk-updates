// Stub the entire PATH to the fixture. This test cannot reach an installed AI CLI.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import pc from '../desktop/app/pc.cjs'
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-fake-cli-'))
const old=process.env.PATH
try{
 const bin=path.join(dir,'node_modules/@openai/codex/bin')
 fs.mkdirSync(bin,{recursive:true})
 fs.writeFileSync(path.join(bin,'codex.js'),`
 const args=process.argv.slice(2)
 if(args[0]==='login'){console.log('Logged in using ChatGPT');process.exit(0)}
 process.stdin.resume()
 process.stdin.once('end',()=>{
  console.log('fixture message')
  console.log(JSON.stringify({type:'thread.started',thread_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'}))
  console.log(JSON.stringify({type:'delta',role:'assistant',text:'진행'}))
  console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:JSON.stringify(args)}}))
 })
 `)
 process.env.PATH=dir
 const person={provider:'codex',config:{model:'demo',effort:'high'}}
 const call=async options=>JSON.parse(await pc.projectAsk(person,'mock',Symbol(),options))
 const safe=await call()
 assert(safe.includes('--ephemeral'))
 assert.equal(safe[safe.indexOf('--sandbox')+1],'read-only')
 const log=[],hooks={session:id=>hooks.thread=id,log:(type,text)=>log.push(text)}
 const fresh=await call(hooks)
 assert(!fresh.includes('--ephemeral')&&!fresh.includes('resume'))
 assert.equal(hooks.thread,'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')
 assert(log.includes('진행'))
 const next=await call(hooks)
 assert.equal(next[next.indexOf('resume')+1],hooks.thread)
 assert.equal(next[next.indexOf('--sandbox')+1],'read-only')
 await assert.rejects(call({...hooks,thread:'other session'}))
 console.log('PASS isolated CLI arguments, mock session capture, resume, typed delta and invalid ID')
}finally{process.env.PATH=old;fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
