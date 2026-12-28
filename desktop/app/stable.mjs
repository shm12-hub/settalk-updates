import fs from 'node:fs'
import path from 'node:path'
import {verify,createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
export const repo='shm12-hub/settalk-updates'
const anchor=process.argv[1]===path.join(import.meta.dirname,'boot.mjs')?import.meta.dirname:(process.env.SETTALK_BASE||import.meta.dirname)
function publicKey(){
 try{return fs.readFileSync(path.join(anchor,'official.pem'))}
 catch{throw Error('업데이트 공개키가 없습니다. 공식 설치 파일로 복구하세요.')}
}
const pub=publicKey()
const hash=b=>createHash('sha256').update(b).digest('hex')
const valid=(x,msg='업데이트 구성을 확인할 수 없습니다.')=>{if(!x)throw Error(msg)}
const fname=n=>/^([A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(n)&&!n.includes('..')&&!n.endsWith('.')&&!/(^|\/)(aux|prn|nul|con|lpt\d|com\d)(\.|$)/i.test(n)
const read=f=>{try{return JSON.parse(fs.readFileSync(f))}catch{return null}}
function signedBody(envelope){
 const {payload,signature}=JSON.parse(envelope)
 const bytes=Buffer.from(payload,'base64')
 valid(bytes.length<=25000000&&verify(null,bytes,pub,Buffer.from(signature,'base64')),'공식 업데이트 서명 확인 실패')
 const v=JSON.parse(gunzipSync(bytes,{maxOutputLength:90000000}))
 valid(v.base==='4.0.3'&&/^v\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v.tag)&&v.repo===repo)
 return v
}
function unpack(envelope){
 const v=signedBody(envelope)
 const names=Object.keys(v.files)
 valid(names.length>0&&names.length<600&&names.every(fname)&&new Set(names.map(n=>n.toLowerCase())).size===names.length)
 for(const n of ['public/office.html','server.mjs','package.json','official.pem','stable.mjs'])valid(names.includes(n))
 valid(v.files['official.pem'].sha===hash(pub))
 return v
}
export function verifyStage(root,tag){
 const v=unpack(fs.readFileSync(path.join(root,'..','signed.json')))
 valid(v.tag===tag)
 const files=fs.readdirSync(root,{recursive:true,withFileTypes:true})
 valid(files.filter(f=>f.isFile()).length===Object.keys(v.files).length&&files.every(f=>f.isDirectory()||f.isFile()))
 for(const [n,f] of Object.entries(v.files))valid(hash(fs.readFileSync(path.join(root,n)))===f.sha,'설치 대기 파일이 바뀌었습니다.')
 valid(read(path.join(root,'package.json'))?.version===tag.slice(1))
 return true
}
async function download(url,asset=false){
 const r=await fetch(url,{headers:{Accept:'application/vnd.github.raw+json','User-Agent':'SetTalk-Personal','Cache-Control':'no-cache'},redirect:asset?'manual':'error',signal:AbortSignal.timeout(30000)})
 if(asset&&[301,302,303,307,308].includes(r.status)){
  const target=new URL(r.headers.get('location'))
  valid(target.origin==='https://release-assets.githubusercontent.com'&&!target.username&&!target.password)
  return download(target.href)
 }
 if(!r.ok)throw Error('업데이트 서버 응답 '+r.status)
 const blocks=[];let size=0
 for await(const chunk of r.body){size+=chunk.length;valid(size<=35000000);blocks.push(chunk)}
 return Buffer.concat(blocks)
}
// A legacy signed delta and a signed index share the same trust anchor.
export async function readRelease(raw,get=download,current=''){
 const index=signedBody(raw)
 if(index.format!=='release-index-v1')return {raw,v:unpack(raw)}
 valid(raw.length<=50000&&/^[a-f0-9]{64}$/.test(index.sha256))
 valid(index.url==='https://github.com/'+repo+'/releases/download/'+index.tag+'/settalk-signed.json')
 if(current&&index.tag.localeCompare(current,'en',{numeric:true})<=0)return {v:index}
 const bundle=await get(index.url,true)
 valid(hash(bundle)===index.sha256,'업데이트 번들 해시 불일치')
 const v=unpack(bundle)
 valid(v.tag===index.tag,'업데이트 버전 불일치')
 return {raw:bundle,v}
}
export async function stable(home,get=download){
 const next=path.join(home,'next.json'),pending=read(next)
 if(fs.existsSync(path.join(home,'auto-off')))return {message:'자동 업데이트 꺼짐'}
 const current='v'+read(path.join(import.meta.dirname,'package.json')).version
 if(pending?.source==='official'&&/^pkg-[a-z0-9]+$/i.test(pending.folder)&&pending.tag.localeCompare(current,'en',{numeric:true})>0){
  try{verifyStage(path.join(home,'updates',pending.folder,'app'),pending.tag);return {ready:true,tag:pending.tag}}catch{fs.rmSync(next,{force:true})}
 }
 let raw
 try{raw=await get('https://api.github.com/repos/'+repo+'/contents/stable.json?ref=main')}
 catch{raw=await get('https://raw.githubusercontent.com/'+repo+'/main/stable.json')}
 const release=await readRelease(raw,get,current),v=release.v
 raw=release.raw
 if(v.tag.localeCompare(current,'en',{numeric:true})<=0)return {message:'최신 버전입니다.'}
 const digest=hash(raw)
 if(read(path.join(home,'failed-stable.json'))?.digest===digest)return {message:'이전 실행 실패로 같은 배포본을 건너뜁니다.'}
 const updates=path.join(home,'updates')
 fs.mkdirSync(updates,{recursive:true})
 const stage=fs.mkdtempSync(path.join(updates,'pkg-')),root=path.join(stage,'app')
 try{
  for(const [n,f] of Object.entries(v.files)){
   const old=path.join(anchor,'..','baseline',n)
   const source=fs.existsSync(old)?old:path.join(anchor,n)
   const original=fs.existsSync(source)?fs.readFileSync(source):Buffer.alloc(0)
   let buf=original
   if(f.data!==undefined){
    valid(Number.isSafeInteger(f.prefix)&&Number.isSafeInteger(f.suffix)&&f.prefix>=0&&f.suffix>=0&&f.prefix+f.suffix<=original.length)
    buf=Buffer.concat([original.subarray(0,f.prefix),Buffer.from(f.data,'base64'),original.subarray(original.length-f.suffix)])
   }
   valid(hash(buf)===f.sha,'기본 설치 파일 또는 변경분이 올바르지 않습니다.')
   const to=path.join(root,n)
   fs.mkdirSync(path.dirname(to),{recursive:true})
   fs.writeFileSync(to,buf,{flag:'wx'})
  }
  fs.writeFileSync(path.join(stage,'signed.json'),raw)
  verifyStage(root,v.tag)
  execFileSync(process.execPath,['--check',path.join(root,'server.mjs')],{windowsHide:true,timeout:20000,stdio:'pipe'})
  valid(!fs.existsSync(path.join(home,'auto-off')),'자동 업데이트 꺼짐')
  fs.writeFileSync(next+'.tmp',JSON.stringify({tag:v.tag,folder:path.basename(stage),repo,digest,source:'official'}),{flush:true})
  fs.renameSync(next+'.tmp',next)
  return {ready:true,tag:v.tag}
 }catch(e){fs.rmSync(stage,{recursive:true,force:true});throw e}
}
