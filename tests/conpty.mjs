import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {streamCheck} from '../desktop/app/check-terminal.mjs'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'셋톡 test '))
const options={cwd,env:{SystemRoot:process.env.SystemRoot,NO_COLOR:'1'},timeout:10000,maxBuffer:128000}
const args=['--permission','--allow-fs-read='+cwd,'--test','--test-isolation=none','--test-reporter=tap','a.test.js']
try{
 const calls=[],lines=[]
 const ctl={signal:new AbortController().signal,log:(kind,line)=>lines.push([kind,line])}
 const fake=(...codes)=>({platform:'win32',spawn(bin,argv,opts){
  calls.push(bin);assert.equal(opts.cwd,cwd);assert.equal(opts.shell,false);assert.equal(opts.stdio[0],'ignore')
  if(bin===process.execPath)assert.deepEqual(argv,args)
  else{assert(bin.endsWith('check-conpty.exe'));assert.deepEqual(argv,[process.execPath,...args])}
  const child=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough(),kill(){child.emit('close',null)}})
  const code=codes.shift()
  if(code!==null)setImmediate(()=>{
   if(code!==125)child.stdout.end('\x1b[32mok\x1b[0m\r\n')
   child.emit('close',code)
  })
  return child
 }})
 const run=(runtime,control=ctl,opts=options)=>streamCheck(process.execPath,args,opts,control,runtime)
 assert.match((await run(fake(0))).stdout,/ok/);assert.deepEqual(lines[0],['PTY','ok'])
 calls.length=0
 await run(fake(125,0));assert.equal(calls.length,2);assert.equal(calls[1],process.execPath)
 calls.length=0
 await assert.rejects(run(fake(1)),/실패/);assert.equal(calls.length,1)
 calls.length=0
 const ac=new AbortController()
 const pending=run(fake(null),{...ctl,signal:ac.signal});ac.abort()
 await assert.rejects(pending,{name:'AbortError'});assert.equal(calls.length,1)
 await assert.rejects(run(fake(null),ctl,{...options,timeout:50}),/시간 초과/)
 assert.equal(calls.length,2)
 console.log('PASS simulated ConPTY argv, isolation, fallback, failure, cancel, timeout')
 fs.writeFileSync(path.join(cwd,args.at(-1)),"require('node:test')('safe',()=>console.log('tty='+!!process.stdout.isTTY))")
 lines.length=0
 const output=await run(undefined)
 assert.match(output.stdout,/# pass 1/)
 const native=output.terminal!=='pipe'
 console.log('Selected transport',output.terminal)
 if(process.platform==='win32'&&process.env.CI==='true')assert.equal(output.terminal,'windows')
 if(native)assert.match(output.stdout,/tty=true/)
 if(process.env.SETTALK_REQUIRE_CONPTY==='1')assert(process.platform==='win32'&&native,'Windows ConPTY required')
 console.log('PASS actual selected test',process.platform,native?'PTY':'pipe')
 const stopped=new AbortController()
 let started=false
 fs.writeFileSync(path.join(cwd,args.at(-1)),"console.log('fixture-ready');setInterval(()=>{},1000)")
 await assert.rejects(run(undefined,{signal:stopped.signal,log(kind,line){
  if(line.includes('fixture-ready')&&!started){started=true;stopped.abort()}
 }}),{name:'AbortError'})
 assert(started)
 await assert.rejects(run(undefined,ctl,{...options,timeout:500}),/시간 초과/)
 fs.writeFileSync(path.join(cwd,args.at(-1)),"console.log('x'.repeat(8192))")
 await assert.rejects(run(undefined,ctl,{...options,maxBuffer:2048}),/한도/)
 console.log('PASS actual restricted test cancel, timeout and output bound',process.platform)
}finally{fs.rmSync(cwd,{recursive:true,force:true,maxRetries:4})}
