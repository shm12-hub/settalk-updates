import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {verify,createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
const sha=b=>createHash('sha256').update(b).digest('hex')
const key=fs.readFileSync('build-tools/baseline-4.0.3/official.pem')
const args=process.argv.slice(2)
const online=args.at(-1)==='--online'
if(online)args.pop()
assert(!args.length||(args.length===2&&['--stage','--bundle'].includes(args[0])&&args[1]),'Expected [--stage directory | --bundle file] [--online]')
const manifest=fs.readFileSync(path.join(args[0]==='--stage'?args[1]:'.','stable.json'))
const env=JSON.parse(manifest)
const body=Buffer.from(env.payload,'base64')
assert(verify(null,body,key,Buffer.from(env.signature,'base64')))
let v=JSON.parse(gunzipSync(body,{maxOutputLength:90000000}))
if(args.length||online)assert.equal(v.format,'release-index-v1')
if(v.format==='release-index-v1'){
 assert(manifest.length<=50000)
 assert(/^v[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}$/.test(v.tag))
 assert.equal(v.repo,'shm12-hub/settalk-updates')
 assert.equal(v.base,'4.0.3')
 assert.equal(v.url,'https://github.com/'+v.repo+'/releases/download/'+v.tag+'/settalk-signed.json')
 const local=args[0]==='--bundle'?args[1]:args[0]==='--stage'?path.join(args[1],'settalk-signed.json'):
  fs.existsSync('dist/settalk-signed.json')?'dist/settalk-signed.json':'desktop/signed.json'
 let asset
 if(online||(!args.length&&process.env.GITHUB_ACTIONS==='true'&&!fs.existsSync(local))){
  // Use the desktop verifier and its restricted redirect policy for the published asset.
  const {readRelease}=await import('../desktop/app/stable.mjs')
  asset=(await readRelease(manifest)).raw
  if(args.length)assert.equal(sha(asset),sha(fs.readFileSync(local)))
  console.log('PASS published release asset',v.tag)
 }else asset=fs.readFileSync(local)
 assert.equal(sha(asset),v.sha256)
 const signed=JSON.parse(asset),raw=Buffer.from(signed.payload,'base64')
 assert(verify(null,raw,key,Buffer.from(signed.signature,'base64')))
 const release=JSON.parse(gunzipSync(raw,{maxOutputLength:90000000}))
 assert.equal(release.tag,v.tag)
 v=release
}
assert.equal(v.repo,'shm12-hub/settalk-updates')
assert.equal(v.base,'4.0.3')
const version=JSON.parse(fs.readFileSync('desktop/app/package.json')).version
assert.equal(v.tag,'v'+version)
assert.equal(version,JSON.parse(fs.readFileSync('package.json')).version)
assert.equal(fs.readFileSync('desktop/app/public/office.html','utf8').match(/<title>(.*?)<\/title>/)?.[1],'셋톡 · 개인용 '+version)
const names=fs.readdirSync('desktop/app',{recursive:true}).filter(n=>fs.lstatSync(path.join('desktop/app',n)).isFile()).map(n=>n.split(path.sep).join('/'))
assert.deepEqual(names.sort(),Object.keys(v.files).sort())
for(const name of names){
 const expected=v.files[name],base=path.join('build-tools/baseline-4.0.3',name)
 const original=fs.existsSync(base)?fs.readFileSync(base):Buffer.alloc(0)
 const bytes=expected.data===undefined?original:Buffer.concat([original.subarray(0,expected.prefix),Buffer.from(expected.data,'base64'),original.subarray(original.length-expected.suffix)])
 assert.equal(sha(bytes),expected.sha,name)
 assert.equal(sha(fs.readFileSync(path.join('desktop/app',name))),expected.sha,name)
}
assert.equal(sha(key),v.files['official.pem'].sha)
console.log('PASS',v.tag,names.length,'signed files and reconstructed update')
