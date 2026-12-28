import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {verify,createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
const sha=b=>createHash('sha256').update(b).digest('hex')
const key=fs.readFileSync('build-tools/baseline-4.0.3/official.pem')
const env=JSON.parse(fs.readFileSync('stable.json'))
const body=Buffer.from(env.payload,'base64')
assert(verify(null,body,key,Buffer.from(env.signature,'base64')))
let v=JSON.parse(gunzipSync(body,{maxOutputLength:90000000}))
if(v.format==='release-index-v1'){
 assert(fs.statSync('stable.json').size<=50000)
 assert.equal(v.repo,'shm12-hub/settalk-updates')
 assert.equal(v.base,'4.0.3')
 assert.equal(v.url,'https://github.com/'+v.repo+'/releases/download/'+v.tag+'/settalk-signed.json')
 const asset=fs.readFileSync('desktop/signed.json')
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
