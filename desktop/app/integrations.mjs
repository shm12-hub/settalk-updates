import {execFileSync} from 'node:child_process'
import {setTimeout as sleep} from 'node:timers/promises'
import path from 'node:path'
import fs from 'node:fs'
import {article} from './sources.mjs'
import {guard} from './sensitive.mjs'

const check=(v,m)=>{if(!v)throw Error(m)}
const graph='https://graph.instagram.com/v24.0/'
async function request(url,token,options={},send=fetch){
 check(!token||typeof token==='string'&&/^[!-~]{8,4096}$/.test(token),'토큰을 확인하세요.')
 const headers={'Accept':'application/json',...options.headers}
 if(token)headers.Authorization='Bearer '+token
 try{
  const res=await send(url,{...options,headers,redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  let size=0,chunks=[]
  for await(const part of res.body){
   size+=part.length
   if(size>1048576)throw Error('1MB 초과')
   chunks.push(part)
  }
  const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))
  return options.raw?text:JSON.parse(text)
 }catch(e){
  throw Error('외부 연결 실패 · '+(/^(HTTP \d{3}|1MB 초과)$/.test(e.message)?e.message:'주소, 권한, 토큰과 파일 형식을 확인하세요.'))
 }
}
// User-selected text only. Credentials are never sent to the supplied URL.
export async function reference({source,link,token},send=fetch){
 let u
 try{u=new URL(link)}catch{throw Error('파일 링크를 확인하세요.')}
 check(u.protocol==='https:'&&!u.username&&!u.password,'HTTPS 파일 링크가 필요해요.')
 let text
 if(source==='drive'&&u.host==='drive.google.com'&&/^\/drive\/(?:u\/\d+\/)?folders\/[\w-]+\/?$/.test(u.pathname)){
  check(token,'Drive 폴더를 읽을 액세스 토큰을 입력하세요.')
  const folder=u.pathname.split('/').filter(Boolean).at(-1)
  const params=new URLSearchParams({q:"'"+folder+"' in parents and trashed=false",orderBy:'modifiedTime desc',pageSize:'50',fields:'nextPageToken,files(id,name,mimeType,modifiedTime)',supportsAllDrives:'true',includeItemsFromAllDrives:'true'})
  const data=await request('https://www.googleapis.com/drive/v3/files?'+params,token,{},send)
  const files=data.files?.filter(f=>/^[\w-]+$/.test(f.id)&&/^(?:text\/|application\/(?:vnd\.google-apps\.(?:document|presentation|spreadsheet)|json|xml|javascript)$)/.test(f.mimeType))
  check(files?.length,'최근 50개 항목에 읽을 수 있는 문서가 없어요.')
  return {files:files.map(f=>({name:guard(String(f.name).slice(0,180)),link:'https://drive.google.com/file/d/'+f.id+'/view',at:f.modifiedTime}))}
 }else if(source==='github'&&u.host==='github.com'&&/^\/[\w-]+\/[\w.-]+\/pull\/[1-9]\d*\/checks\/?$/.test(u.pathname)){
  const [,owner,repo,,id]=u.pathname.split('/')
  const base='https://api.github.com/repos/'+owner+'/'+repo
  const pr=await request(base+'/pulls/'+id,token,{},send)
  const sha=pr.head?.sha
  check(/^[a-f0-9]{40}$/.test(sha),'PR 커밋을 확인하세요.')
  const runs=await request(base+'/commits/'+sha+'/check-runs?per_page=100',token,{},send)
  check(Array.isArray(runs.check_runs),'검사 결과를 확인하세요.')
  const lines=runs.check_runs.map(x=>[x.name,x.status,x.conclusion||'판정 대기',x.completed_at].filter(Boolean).join(' · '))
  text=[pr.title,sha,'검사 '+lines.length+' / '+runs.total_count+'건 · 최대 100건',...lines].join('\n')
 }else if(source==='article'){
  check(!token,'공개 기사에 토큰을 사용할 수 없어요.')
  text=await article(u,send)
 }else if(source==='github'&&u.host==='github.com'&&/^\/[\w.-]+\/[\w.-]+\/(issues|pull)\/[1-9]\d*\/?$/.test(u.pathname)){
  const [,owner,repo,kind,id]=u.pathname.split('/')
  const api='https://api.github.com/repos/'+owner+'/'+repo+'/'+(kind==='pull'?'pulls':'issues')+'/'+id
  const item=await request(api,token,{},send)
  check(typeof item.title==='string','이슈나 PR을 확인하세요.')
  const info=[u.origin+u.pathname,item.title,item.state]
  if(kind==='pull'){
   const files=await request(api+'/files?per_page=100',token,{},send)
   check(Array.isArray(files),'변경 파일을 확인하세요.')
   info.push('기준 '+item.base.ref+' ← '+item.head.ref+' · '+item.head.sha,
    '변경 파일 '+files.length+' / '+item.changed_files+'건 (최대 100건)',
    ...files.map(f=>f.status+' '+f.filename+' +'+f.additions+' -'+f.deletions))
  }
  text=[...info,item.body||''].join('\n')
 }else if(source==='github'&&u.host==='github.com'&&/^\/[\w-]+\/[\w.-]+\/(actions|releases)\/?$/.test(u.pathname)){
  const [,owner,repo,kind]=u.pathname.split('/')
  check(!['.','..'].includes(repo)&&!u.search&&!u.hash,'목록 기본 주소를 사용하세요.')
  const api='https://api.github.com/repos/'+owner+'/'+repo+'/'
  const runs=kind==='actions'
  const data=await request(api+(runs?'actions/runs?per_page=10':'releases?per_page=5'),token,{},send)
  const records=runs?data.workflow_runs:data
  check(Array.isArray(records)&&records.length,'조회할 실행 또는 배포 내역이 없습니다.')
  text=[u.origin+u.pathname,...records.map(v=>runs?
   [v.name,v.head_branch,v.head_sha,v.status,v.conclusion||'결과 대기',v.updated_at,v.html_url].join(' · '):
   [v.tag_name,v.draft?'초안':v.prerelease?'사전 공개':'정식',v.published_at,v.html_url,String(v.body||'').slice(0,600)].join(' · '))].join('\n')
 }else if(source==='github'){
  const [,owner,repo,kind,ref,...file]=u.pathname.split('/')
  check(u.host==='github.com'&&kind==='blob'&&file.length&&[owner,repo,ref].every(s=>s&&/^[\w.-]+$/.test(s)),'GitHub 파일 링크를 입력하세요. 브랜치명에 /가 있으면 커밋 링크를 사용하세요.')
  const name=file.map(p=>encodeURIComponent(decodeURIComponent(p))).join('/')
  text=await request('https://api.github.com/repos/'+owner+'/'+repo+'/contents/'+name+'?ref='+encodeURIComponent(ref),token,{raw:true,headers:{Accept:'application/vnd.github.raw+json'}},send)
 }else{
  const id=u.pathname.match(/^\/(?:file|document|presentation|spreadsheets)\/d\/([\w-]+)(?:\/|$)/)?.[1]||u.searchParams.get('id')
  check(source==='drive'&&['drive.google.com','docs.google.com'].includes(u.host)&&id&&/^[\w-]+$/.test(id)&&token,'Google Drive 파일 링크와 읽기용 OAuth 액세스 토큰을 입력하세요.')
  const base='https://www.googleapis.com/drive/v3/files/'+id
  const meta=await request(base+'?fields=mimeType&supportsAllDrives=true',token,{},send)
  const type=meta.mimeType
  const mime=type==='application/vnd.google-apps.spreadsheet'?'text/csv':['application/vnd.google-apps.document','application/vnd.google-apps.presentation'].includes(type)?'text/plain':''
  check(mime||/^(text\/|application\/(json|xml|javascript))/.test(type),'문서, 시트 첫 탭, 슬라이드 또는 텍스트 파일을 선택하세요.')
  text=await request(base+(mime?'/export?mimeType='+encodeURIComponent(mime):'?alt=media&supportsAllDrives=true'),token,{raw:true},send)
 }
 check(text.trim()&&!text.includes('\0'),'내용이 있는 텍스트 파일을 선택하세요.')
 return {text:guard(text.slice(0,8000)),more:text.length>8000}
}
export function imageList(value){
 const urls=String(value||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
 check(urls.length&&urls.length<=30&&new Set(urls).size===urls.length,'서로 다른 사진 링크를 1~30개 입력하세요.')
 for(const link of urls){
  let u
  try{u=new URL(link)}catch{}
  check(u&&u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&link.length<=600&&/\.jpe?g$/i.test(u.pathname),'공개 HTTPS JPG 링크를 한 줄에 하나씩 입력하세요. 서명 주소는 제외하세요.')
 }
 return urls
}
function protect(input,decode=false){
 check(process.platform==='win32','계정 저장은 Windows PC에서만 지원해요.')
 const script='$ErrorActionPreference="Stop"; Add-Type -AssemblyName System.Security; $v=[Console]::In.ReadToEnd(); $d=[Security.Cryptography.ProtectedData]; '+(decode?
 '[Console]::Write([Text.Encoding]::UTF8.GetString($d::Unprotect([Convert]::FromBase64String($v),$null,"CurrentUser")))':
 '[Console]::Write([Convert]::ToBase64String($d::Protect([Text.Encoding]::UTF8.GetBytes($v),$null,"CurrentUser")))')
 try{return execFileSync(path.win32.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command',script],{input,encoding:'utf8',windowsHide:true,timeout:10000,stdio:['pipe','pipe','ignore']})}
 catch{throw Error('Windows 계정 보호 저장소를 확인하세요.')}
}
export function instagram(dir,send=fetch,crypt=protect){
 const file=path.join(dir,'instagram.dpapi')
 const read=()=>JSON.parse(fs.readFileSync(file,'utf8'))
 function account(){
  try{const {id,name}=read();return {id,name}}catch{return null}
 }
 async function connect(token){
  check(token,'Instagram 로그인 액세스 토큰이 필요해요.')
  const user=await request(graph+'me?fields=user_id,username',token,{},send)
  const id=String(user.user_id||user.id)
  check(/^\d+$/.test(id)&&user.username,'Instagram 프로 계정을 확인하세요.')
  const record={id,name:user.username,secret:crypt(token)}
  fs.writeFileSync(file+'.tmp',JSON.stringify(record),{mode:0o600,flush:true})
  fs.renameSync(file+'.tmp',file)
  return account()
 }
 async function publish({accountId,image,caption},active){
  const {id,secret}=read()
  check(id===accountId&&active(),'계정 변경 또는 중지')
  const token=crypt(secret,true)
  imageList(image)
  guard(caption)
  check(caption.trim()&&caption.length<=2200,'캡션 길이 확인')
  const post=(route,body)=>request(graph+id+'/'+route,token,{method:'POST',body:new URLSearchParams(body)},send)
  const c=await post('media',{image_url:image,caption})
  check(/^\d+$/.test(c.id),'사진 등록 실패')
  for(let n=0;n<10;n++){
   check(active()&&account()?.id===id,'게시 중지')
   const s=await request(graph+c.id+'?fields=status_code',token,{},send)
   if(s.status_code==='FINISHED'){
    check(active()&&account()?.id===id,'게시 중지')
    const p=await post('media_publish',{creation_id:c.id})
    check(/^\d+$/.test(p.id),'게시 결과 확인 필요')
    return String(p.id)
   }
   check(s.status_code==='IN_PROGRESS','사진 처리 실패')
   await sleep(5000)
  }
  throw Error('사진 처리 시간 초과')
 }
 return {account,connect,publish,disconnect:()=>{fs.rmSync(file,{force:true});return {ok:true}}}
}

// Explicitly requested single file creation. Never overwrite or change sharing permissions.
export async function uploadResult(doc,token,send=fetch,folder=''){
 check(typeof token==='string'&&token.length>=8,'Drive 쓰기 권한이 있는 토큰이 필요해요.')
 const boundary='settalk_'+crypto.randomUUID()
 const parent=String(folder).trim().match(/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)\/?(?:\?[^#]*)?$/)?.[1]
 check(!folder||parent,'저장할 Google Drive 폴더 주소를 확인하세요.')
 const meta=JSON.stringify({name:doc.name,mimeType:'text/plain',...(parent?{parents:[parent]}:{})})
 const body=['--'+boundary,'Content-Type: application/json; charset=UTF-8','',meta,'--'+boundary,'Content-Type: text/plain; charset=UTF-8','',doc.text,'--'+boundary+'--',''].join('\r\n')
 const result=await request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,size,sha256Checksum'+(parent?',parents&supportsAllDrives=true':''),token,{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body},send)
 check((!parent||result.parents?.includes(parent))&&/^[\w-]+$/.test(result.id||'')&&Number(result.size)===Buffer.byteLength(doc.text)&&result.sha256Checksum===doc.digest,'저장 검증 실패 · Drive에서 파일을 확인하세요.')
 return {url:'https://drive.google.com/open?id='+result.id}
}
