import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {guard} from './sensitive.mjs'
export function rules(root){
 const out=[]
 for(const name of ['AGENTS.md','CLAUDE.md','.cursorrules','package.json']){
  const file=path.join(root,name),s=fs.lstatSync(file,{throwIfNoEntry:false})
  if(!s?.isFile()||s.size>32768||s.nlink!==1)continue
  try{
   let text=fs.readFileSync(file,'utf8')
   if(name==='package.json')text=JSON.stringify(JSON.parse(text).scripts||{})
   if(text!=='{}'&&text.trim())out.push({name,text:guard(text).slice(0,4096)})
  }catch{}
 }
 return out
}
export async function withImages(images,run){
 if(!Array.isArray(images)||!images.length||images.length>4)throw Error('이미지는 1~4장까지 가능합니다.')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-vision-'))
 try{
  const paths=[]
  const valid=images.map((url,i)=>{
   if(typeof url!=='string'||url.length>6990600)throw Error('장당 5MB 이하입니다.')
   const [prefix,data]=url.split(',')
   const b=Buffer.from(data||'','base64')
   const type=b.subarray(0,8).toString('hex')==='89504e470d0a1a0a'?'png':b.subarray(0,3).toString('hex')==='ffd8ff'?'jpeg':b.toString('latin1',0,4)==='RIFF'&&b.toString('latin1',8,12)==='WEBP'?'webp':''
   if(!type||prefix!=='data:image/'+type+';base64'||b.length>5242880||b.length<16||url!==prefix+','+b.toString('base64'))throw Error('이미지 형식을 확인하세요.')
   const file=path.join(dir,i+'.'+type);paths.push(file)
   fs.writeFileSync(file,b,{flag:'wx',mode:0o600})
   return url
  })
  return await run(valid,paths,dir)
 }finally{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})}
}
