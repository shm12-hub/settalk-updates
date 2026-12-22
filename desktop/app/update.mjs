import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createHash,verify,createPublicKey} from 'node:crypto'
const exec=promisify(execFile)
async function github(args){
 try{return (await exec('gh.exe',args,{timeout:120000,windowsHide:true,env:{...process.env,GH_HOST:'github.com',GH_PROMPT_DISABLED:'1'}})).stdout}
 catch{throw Error('GitHub CLI 로그인과 릴리스를 확인하세요.')}
}
export async function update(dir,gh=github,setting){
 const configured=setting!==undefined
 const file=path.join(dir,'update-repo.txt')
 if(!configured&&!fs.existsSync(file))return {message:'비공개 업데이트 저장소 미연결'}
 const repo=configured?String(setting).trim():fs.readFileSync(file,'utf8').trim()
 if(!/^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9._-]*$/i.test(repo))throw Error('업데이트 저장소 이름을 확인하세요.')
 const meta=JSON.parse(await gh(['repo','view',repo,'--json','isPrivate,nameWithOwner,viewerPermission']))
 if(meta.viewerPermission!=='ADMIN'||typeof meta.isPrivate!=='boolean'||meta.nameWithOwner?.toLowerCase()!==repo.toLowerCase())throw Error('공개 여부 및 저장소 관리자 권한을 확인하세요.')
 const keyFile=path.join(dir,'release-public.pem')
 const signed=!meta.isPrivate||fs.existsSync(keyFile)||fs.existsSync(path.join(dir,'require-signature'))
 if(signed&&!fs.existsSync(keyFile))throw Error('공개 저장소 연결에 필요한 release-public.pem 공개키가 없습니다.')
 if(signed)fs.writeFileSync(path.join(dir,'require-signature'),'1')
 if(configured&&(!fs.existsSync(file)||fs.readFileSync(file,'utf8').trim()!==repo)){
  fs.writeFileSync(file,repo,{mode:0o600})
  fs.rmSync(path.join(dir,'next.json'),{force:true})
 }
 const r=JSON.parse(await gh(['release','view','-R',repo,'--json','tagName,assets,isPrerelease,isDraft']))
 const tag=r.tagName
 if(!/^v\d+\.\d+\.\d+$/.test(tag)||r.isPrerelease||r.isDraft)return {message:'정식 버전이 없습니다.'}
 const current=JSON.parse(fs.readFileSync(path.join(import.meta.dirname,'package.json'))).version
 const comparison=current.split('-')[0].localeCompare(tag.slice(1),'en',{numeric:true})
 if(comparison>0||(comparison===0&&!current.includes('-')))return {message:'최신 버전입니다.'}
 const fileName='SetTalk-Portable.zip'
 const asset=r.assets.find(a=>a.name===fileName)
 if(!/^sha256:[a-f0-9]{64}$/.test(asset?.digest)||!Number.isSafeInteger(asset.size)||asset.size<1||asset.size>100000000)throw Error('검증할 수 있는 설치 파일이 없어요.')
 const target=path.join(dir,'updates',tag),dest=path.join(target,fileName)
 fs.mkdirSync(target,{recursive:true})
 if(!fs.existsSync(dest)){
  const temp=fs.mkdtempSync(path.join(target,'dl-'))
  try{
   await gh(['release','download',tag,'-R',repo,'--pattern',fileName,'--dir',temp])
   const pkg=path.join(temp,fileName)
   if('sha256:'+createHash('sha256').update(fs.readFileSync(pkg)).digest('hex')!==asset.digest)throw Error('업데이트 파일이 일치하지 않아요.')
   fs.renameSync(pkg,dest)
  }finally{fs.rmSync(temp,{recursive:true,force:true})}
 }
 if('sha256:'+createHash('sha256').update(fs.readFileSync(dest)).digest('hex')!==asset.digest)throw Error('기존 다운로드의 무결성을 확인하세요.')
 if(fs.statSync(dest).size!==asset.size)throw Error('업데이트 크기가 일치하지 않습니다.')
 if(signed){
  const sigName=fileName+'.sig'
  if(!r.assets.some(a=>a.name===sigName&&a.size===64))throw Error('정식 배포 서명이 없습니다.')
  const tmp=fs.mkdtempSync(path.join(target,'verify-'))
  try{
   await gh(['release','download',tag,'-R',repo,'--pattern',sigName,'--dir',tmp])
   const key=createPublicKey(fs.readFileSync(keyFile))
   if(key.asymmetricKeyType!=='ed25519'||!verify(null,fs.readFileSync(dest),key,fs.readFileSync(path.join(tmp,sigName))))throw Error('배포 서명 불일치')
  }finally{fs.rmSync(tmp,{recursive:true,force:true})}
 }
 const next=path.join(dir,'next.json')
 if(fs.existsSync(next)){
  const old=JSON.parse(fs.readFileSync(next))
  if(old.repo===repo&&old.tag===tag&&old.digest===asset.digest&&fs.existsSync(path.join(dir,'updates',old.folder,'app','server.mjs')))return {tag,ready:true}
 }
 const stage=fs.mkdtempSync(path.join(dir,'updates','pkg-'))
 try{
  const win=process.platform==='win32'
  const tool=win?path.join(process.env.SystemRoot,'System32','tar.exe'):'unzip'
  const opts={timeout:60000,windowsHide:true}
  const list=(await exec(tool,win?['-tf',dest]:['-Z1',dest],opts)).stdout.trim().split(/\r?\n/)
  if(list.length>500||!list.every(n=>/^(?:Start-SetTalk[.]cmd|app\/[a-zA-Z0-9_./-]+)$/.test(n)&&!n.includes('..')))throw Error('잘못된 업데이트 구성입니다.')
  await exec(tool,win?['-xf',dest,'-C',stage]:['-q',dest,'-d',stage],opts)
  const app=path.join(stage,'app')
  const pkg=JSON.parse(fs.readFileSync(path.join(app,'package.json')))
  if(pkg.name!=='settalk-personal'||'v'+pkg.version!==tag||!fs.existsSync(path.join(app,'public','office.html')))throw Error('버전 정보가 다릅니다.')
  await exec(process.execPath,['--check',path.join(app,'server.mjs')],opts)
  if(fs.readFileSync(file,'utf8').trim()!==repo)throw Error('저장소 연결이 변경됐습니다.')
  fs.writeFileSync(next+'.tmp',JSON.stringify({tag,folder:path.basename(stage),repo,digest:asset.digest}))
  fs.renameSync(next+'.tmp',next)
  return {tag,ready:true}
 }catch(e){fs.rmSync(stage,{recursive:true,force:true});throw Error('업데이트 준비 실패. 기존 버전을 유지합니다.')}
}
