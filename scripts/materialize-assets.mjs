import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
const root=fileURLToPath(new URL('../',import.meta.url))
const manifest=JSON.parse(fs.readFileSync(path.join(root,'assets','runtime.json'),'utf8'))
const sha=data=>createHash('sha256').update(data).digest('hex')
const compressed=fs.readFileSync(path.join(root,'assets',manifest.file+'.gz'))
if(sha(compressed)!==manifest.compressedSha256)throw Error('Compressed runtime checksum mismatch')
const data=gunzipSync(compressed)
if(sha(data)!==manifest.sha256)throw Error('Runtime checksum mismatch')
for(const directory of manifest.destinations){
 const destination=path.join(root,directory,manifest.file)
 if(fs.existsSync(destination)&&sha(fs.readFileSync(destination))===manifest.sha256)continue
 fs.mkdirSync(path.dirname(destination),{recursive:true})
 fs.writeFileSync(destination,data)
}
// Preserve the signed baseline. Refuse to overwrite a locally edited shared asset.
for(const [file,digest] of Object.entries(JSON.parse(fs.readFileSync(path.join(root,'assets/shared.json'))))){
 const bytes=file==='art.js'?gunzipSync(fs.readFileSync(path.join(root,'assets/art.js.gz'))):fs.readFileSync(path.join(root,'desktop/app/public',file))
 if(sha(bytes)!==digest)throw Error('Shared asset changed: '+file)
 for(const relative of ['web/public','build-tools/baseline-4.0.3/public']){
  const dest=path.join(root,relative,file)
  if(fs.existsSync(dest)){
   if(sha(fs.readFileSync(dest))!==digest)throw Error('Local asset conflict: '+dest)
  }else{
   fs.mkdirSync(path.dirname(dest),{recursive:true})
   fs.writeFileSync(dest,bytes,{flag:'wx'})
  }
 }
}
