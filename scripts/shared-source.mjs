import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=new URL('../',import.meta.url)
const targets=[]
for(const [pkg,dir] of [['core','worker'],['ui','public']]){
 for(const name of fs.readdirSync(new URL('packages/'+pkg+'/',root))){
  const file=new URL('packages/'+pkg+'/'+name,root)
  if(!fs.statSync(file).isFile())continue
  const source=fs.readFileSync(file)
  for(const app of ['desktop/app','web']){
   if(name==='software.js'&&app==='desktop/app')continue
   const target=new URL(app+'/'+dir+'/'+name,root)
   if(fs.existsSync(target)&&fs.readFileSync(target).equals(source))continue
   if(!process.argv.includes('--sync'))throw Error('공유 원본과 다릅니다. 변경 사항을 먼저 대조하세요. '+fileURLToPath(target))
   targets.push([target,source])
  }
 }
}
for(const [target,source] of targets)fs.writeFileSync(target,source)
