import {releaseAssets} from '../build-tools/make-stable.mjs'
// Offline rehearsal only. No repository manifests or installation files are changed.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import assert from 'node:assert/strict'
import {createHash,createPrivateKey,createPublicKey,sign} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
import {verifyStage,repo,readRelease} from '../desktop/app/stable.mjs'
const input=process.env.SETTALK_LOCAL_KEY
if(!input)throw Error('로컬 서명 키 경로가 없습니다.')
const key=createPrivateKey(fs.readFileSync(input))
assert.equal(key.asymmetricKeyType,'ed25519')
assert(createPublicKey(key).equals(createPublicKey(fs.readFileSync('build-tools/baseline-4.0.3/official.pem'))))
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-verification-'))
const sha=b=>createHash('sha256').update(b).digest('hex')
const prior=sha(fs.readFileSync('stable.json'))
try{
 for(const name of ['desktop/app','package.json','build-tools/baseline-4.0.3'])fs.cpSync(name,path.join(dir,name),{recursive:true})
 const app=path.join(dir,'desktop/app')
 const tag='v'+JSON.parse(fs.readFileSync(path.join(app,'package.json'))).version
 const files={}
 for(const n of fs.readdirSync(app,{recursive:true}).sort()){
  const full=path.join(app,n),stat=fs.lstatSync(full)
  if(stat.isDirectory())continue
  assert(stat.isFile())
  const source=fs.readFileSync(full)
  const base=path.join(dir,'build-tools/baseline-4.0.3',n)
  const old=fs.existsSync(base)?fs.readFileSync(base):Buffer.alloc(0)
  const entry=files[n.split(path.sep).join('/')]={sha:sha(source)}
  if(!old.equals(source)){
   let prefix=0,suffix=0
   const len=Math.min(old.length,source.length)
   while(prefix<len&&old[prefix]===source[prefix])prefix++
   while(prefix+suffix<len&&old[old.length-suffix-1]===source[source.length-suffix-1])suffix++
   Object.assign(entry,{prefix,suffix,data:source.subarray(prefix,source.length-suffix).toString('base64')})
  }
 }
 const payload=gzipSync(JSON.stringify({repo,base:'4.0.3',tag,files}))
 const envelope=JSON.stringify({payload:payload.toString('base64'),signature:sign(null,payload,key).toString('base64')})
 for(const name of ['stable.json','desktop/signed.json'])fs.writeFileSync(path.join(dir,name),envelope,{mode:0o600})
 const result=execFileSync(process.execPath,[path.resolve('scripts/verify-release.mjs')],{cwd:dir,encoding:'utf8'})
 const bundle=Buffer.from(envelope)
 const {index:manifest,url}=releaseAssets(bundle,key,createPublicKey(key))
 assert(manifest.length<=50000)
 assert.equal((await readRelease(manifest,async link=>{assert.equal(link,url);return bundle})).v.tag,tag)
 assert.equal((await readRelease(manifest,()=>assert.fail(),tag)).v.tag,tag)
 assert.equal((await readRelease(bundle,()=>assert.fail())).v.tag,tag)
 await assert.rejects(readRelease(manifest,async()=>Buffer.concat([bundle,Buffer.from(' ')])),/해시/)
 fs.writeFileSync(path.join(dir,'stable.json'),manifest)
 execFileSync(process.execPath,[path.resolve('scripts/verify-release.mjs')],{cwd:dir})
 console.log('LOCAL ONLY signed index',manifest.length,'bytes, offline asset, legacy, tamper and no redownload')
 assert(verifyStage(app,tag))
 fs.appendFileSync(path.join(app,'public/office.html'),' ')
 assert.throws(()=>verifyStage(app,tag))
 if(process.argv[2]==='--stage-index'){
  const target=path.resolve(process.argv[3]||'')
  assert(!fs.existsSync(target),'Use a new, empty staging location')
  fs.mkdirSync(target,{mode:0o700})
  fs.writeFileSync(path.join(target,'settalk-signed.json'),bundle,{flag:'wx',mode:0o600})
  fs.writeFileSync(path.join(target,'stable.json'),manifest,{flag:'wx',mode:0o600})
  console.log('Offline release files only',tag,url)
 }
 console.log('LOCAL ONLY',result.trim(),'+ staged update and tamper detection')
}finally{
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})
 assert.equal(prior,sha(fs.readFileSync('stable.json')))
}
