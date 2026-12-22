import {createHash,sign,verify} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {gzipSync} from 'node:zlib'
const sha=b=>createHash('sha256').update(b).digest('hex')
export function pack(dir,base='build-tools/baseline-4.0.3'){
 const files={}
 for(const name of fs.readdirSync(dir,{recursive:true}).sort()){
  const file=path.join(dir,name)
  if(fs.lstatSync(file).isDirectory())continue
  if(!fs.lstatSync(file).isFile()||/(^|\/)[.]|private|\.env|\.sqlite|\.log|\.key|\.pem(?!$)/i.test(name)||name.endsWith('.pem')&&name!=='official.pem')throw Error(name)
  const b=fs.readFileSync(file),old=path.join(base,name),same=fs.existsSync(old)&&fs.readFileSync(old).equals(b)
  let delta={}
  if(!same){
   const source=fs.existsSync(old)?fs.readFileSync(old):Buffer.alloc(0)
   const bound=Math.min(source.length,b.length)
   let prefix=0,suffix=0
   while(prefix<bound&&source[prefix]===b[prefix])prefix++
   while(suffix<bound-prefix&&source[source.length-1-suffix]===b[b.length-1-suffix])suffix++
   delta={prefix,suffix,data:b.subarray(prefix,b.length-suffix).toString('base64')}
  }
  files[name.replaceAll('\\','/')]={sha:sha(b),...delta}
 }
 const tag='v'+JSON.parse(fs.readFileSync(path.join(dir,'package.json'))).version
 const data=gzipSync(JSON.stringify({repo:'shm12-hub/settalk-updates',base:'4.0.3',tag,files}))
 const signature=sign(null,data,fs.readFileSync('.settalk-signing/release.pem'))
 if(!verify(null,data,fs.readFileSync(path.join(base,'official.pem')),signature))throw Error('key mismatch')
 return JSON.stringify({payload:data.toString('base64'),signature:signature.toString('base64')})+'\n'
}
if(process.argv[1]===import.meta.filename)fs.writeFileSync('stable.json',pack(process.argv[2]))
