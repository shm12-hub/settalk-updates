// Offline upgrade from the deployed 6.5.2 receiver. Only reads local signed artifacts.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
const [base,stage]=process.argv.slice(2)
assert(base&&stage,'Expected the 6.5.2 git revision and staged release directory')
const source=path.resolve('build-tools/baseline-4.0.3')
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-upgrade-'))
try{
 for(const name of ['stable.mjs','package.json','official.pem']){
  fs.writeFileSync(path.join(tmp,name),execFileSync('git',['show',base+':desktop/app/'+name]))
 }
 assert.equal(JSON.parse(fs.readFileSync(path.join(tmp,'package.json'))).version,'6.5.2')
 process.env.SETTALK_BASE=source
 const {stable,verifyStage}=await import(pathToFileURL(path.join(tmp,'stable.mjs')))
 const index=fs.readFileSync(path.join(stage,'stable.json'))
 const asset=fs.readFileSync(path.join(stage,'settalk-signed.json'))
 const url='https://github.com/shm12-hub/settalk-updates/releases/download/v6.5.3/settalk-signed.json'
 const home=path.join(tmp,'profile')
 const request=bytes=>async(link,isAsset)=>{
  if(!isAsset){assert(link.endsWith('/contents/stable.json?ref=main'));return index}
  assert.equal(link,url)
  return bytes
 }
 await assert.rejects(stable(home,request(asset.subarray(1))),/해시/)
 assert(!fs.existsSync(path.join(home,'next.json')))
 const ok=await stable(home,request(asset))
 assert.deepEqual(ok,{ready:true,tag:'v6.5.3'})
 const next=JSON.parse(fs.readFileSync(path.join(home,'next.json')))
 assert(verifyStage(path.join(home,'updates',next.folder,'app'),ok.tag))
 assert.deepEqual(await stable(home,()=>assert.fail('unexpected download')),ok)
 console.log('PASS 6.5.2 → 6.5.3 offline upgrade, damaged asset rejection and pending reuse')
}finally{fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
