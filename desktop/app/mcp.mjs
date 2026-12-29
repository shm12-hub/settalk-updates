import path from 'node:path'
import {bridgeVault} from './session-store.mjs'

function credentials(home,root,input,protect){
 const {name,address}=normalize(input)
 if(!address.startsWith('https://'))throw new ClientError('원격 프리셋만 인증을 지원합니다.')
 const scope=createHash('sha256').update(JSON.stringify([root,name,address])).digest('hex')
 const vault=bridgeVault(path.join(home,'mcp-'+scope+'.dpapi'),protect)
 return {scope,vault}
}
export function setAuth(home,root,entry,kind,token,protect){
 const {scope,vault}=credentials(home,root,entry,protect)
 if(kind==='remove')return vault.remove()
 if(!['bearer','api-key','context7'].includes(kind)||typeof token!=='string'||!/^[-A-Za-z0-9_~+./=]{1,4096}$/.test(token))throw new ClientError('인증 형식과 키를 확인하세요.')
 vault.save({scope,kind,token})
}
export function authenticated(home,root,entry,request=fetch,protect){
 if(!entry?.address?.startsWith('https://'))return request
 const {scope,vault}=credentials(home,root,entry,protect)
 const auth=vault.load()
 if(!auth)return request
 if(auth.scope!==scope)throw new ClientError('서버 인증 정보를 다시 등록하세요.')
 return (url,init)=>{
  if(url!==entry.address||init.redirect!=='error')throw new ClientError('등록 주소만 사용하세요.')
  const header=auth.kind==='context7'?'CONTEXT7_API_KEY':auth.kind==='api-key'?'X-API-Key':'Authorization'
  return request(url,{...init,headers:{...init.headers,[header]:(header==='Authorization'?'Bearer ':'')+auth.token}})
 }
}

import fs from 'node:fs'
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {limitedStream,childEnv,executable} from './providers/index.mjs'
import stopTree from './process-tree.cjs'
import {guard} from './sensitive.mjs'

// Project-scoped catalog. Discovery never calls tools and never follows redirects.
class ClientError extends Error {}
export function normalize(entry){
 const {name,address,enabled}=entry||{}
 if(!/^[a-z][a-z0-9_-]{1,31}$/.test(name)||typeof address!=='string')throw new ClientError('서버 이름을 확인하세요.')
 if(address.startsWith('https://')){
  if(!Object.values({'github': 'https://api.githubcopilot.com/mcp/', 'notion': 'https://mcp.notion.com/mcp', 'supabase': 'https://mcp.supabase.com/mcp', 'calendar': 'https://calendarmcp.googleapis.com/mcp/v1', 'context7': 'https://mcp.context7.com/mcp'}).includes(address))throw new ClientError('등록된 프리셋 주소만 허용합니다.')
 }else if(address.startsWith('http://')){
  const url=new URL(address)
  if(url.href!==address||url.hostname!=='127.0.0.1'||url.username||url.password||url.search||url.hash||+url.port<1024||[39178,39179,18443].includes(+url.port)||url.pathname!=='/mcp')throw new ClientError('로컬 MCP 주소를 확인하세요.')
 }else if(!/^mcp-server-[a-z0-9-]{1,48}$/.test(address))throw new ClientError('등록된 MCP 실행 파일 이름을 사용하세요.')
 return {name,address,enabled:enabled===true}
}
export function catalog(home,root,entries){
 const file=path.join(home,'mcp-'+createHash('sha256').update(root).digest('hex')+'.json')
 if(entries===undefined)entries=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[]
 else{
  if(!Array.isArray(entries)||entries.length>12||new Set(entries.map(x=>x.name)).size!==entries.length)throw new ClientError('서버 목록을 확인하세요.')
  fs.mkdirSync(home,{recursive:true})
  const old=fs.existsSync(file)?catalog(home,root):[]
  const next=entries.map(normalize)
  fs.writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600,flush:true})
  fs.renameSync(file+'.tmp',file)
  for(const s of old)if(s.address.startsWith('https://')&&!next.some(n=>n.name===s.name&&n.address===s.address))setAuth(home,root,s,'remove')
 }
 return entries.map(normalize)
}
async function replyFrom(stream,id){
 const decoder=new TextDecoder()
 let buffer='',size=0
 for await(const chunk of stream){
  if((size+=chunk.byteLength)>128000)throw new ClientError('MCP 응답이 너무 큽니다.')
  buffer+=decoder.decode(chunk,{stream:true})
  const frames=buffer.split(/\r?\n\r?\n/);buffer=frames.pop()
  for(const frame of frames){
   const text=frame.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n')
   if(!text)continue
   const v=JSON.parse(text)
   if(v?.id===id)return v
  }
 }
 throw new ClientError('MCP 응답이 완료되기 전에 연결이 끊겼습니다.')
}
export async function discover(input,request=fetch){
 return connect(input,request)
}
async function connect(input,request,call,abort){
 try{return await query(input,request,call,abort)}
 catch(e){
  if(e?.name==='TimeoutError'||e?.name==='AbortError')throw new ClientError('MCP 응답 시간이 초과됐습니다.')
  if(e instanceof SyntaxError)throw new ClientError('MCP JSON 응답 형식을 확인하세요.')
  if(e instanceof ClientError)throw e
  throw new ClientError('MCP 서버 실행과 연결 상태를 확인하세요.')
 }
}
async function query(input,request,call,abort){
 const server=normalize(input)
 if(!server.enabled)throw new ClientError('비활성 서버입니다.')
 const signal=AbortSignal.any([AbortSignal.timeout(8000),...(abort?[abort]:[])])
 let proc,lines,session
 async function rpc(method,params,id){
  const msg={jsonrpc:'2.0',method,params,id}
  let result
  if(proc){
   proc.stdin.write(JSON.stringify(msg)+'\n')
   if(!id)return
   for(let i=0;i<12;i++){
    const item=await lines.next()
    if(item.done||item.value.length>128000)throw new ClientError('MCP 연결 종료')
    result=JSON.parse(item.value)
    if(result.id===id)break
   }
  }else{
   const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream','MCP-Protocol-Version':'2025-06-18'}
   if(session)headers['Mcp-Session-Id']=session
   const r=await request(server.address,{method:'POST',headers,body:JSON.stringify(msg),redirect:'error',signal})
   if(!r.ok){
    await r.body?.cancel().catch(()=>{})
    throw new ClientError([401,403].includes(r.status)?'MCP 서버 접근 권한을 확인하세요.':r.status===429?'MCP 요청 한도에 도달했습니다.':'MCP 연결 실패')
   }
   session=r.headers.get('mcp-session-id')||session
   if(!id){await r.body?.cancel();return}
   if(/^text\/event-stream\b/i.test(r.headers.get('content-type')||''))result=await replyFrom(r.body,id)
   else result=JSON.parse(await limitedStream(r.body,128000))
  }
  if(result?.id!==id||result.error||!result.result)throw new ClientError('MCP 응답을 확인하세요.')
  return result.result
 }
 try{
  if(!server.address.startsWith('http')){
   proc=spawn(executable(server.address),[],{cwd:path.dirname(process.execPath),env:childEnv(),shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']})
   const stop=()=>stopTree(proc)
   proc.stdin.on('error',stop);proc.on('error',()=>proc.stdout.destroy())
   let bytes=0
   proc.stdout.on('data',chunk=>{if((bytes+=chunk.length)>256000)stop()})
   signal.addEventListener('abort',stop,{once:true})
   lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]()
  }
  await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'SetTalk',version:'1'}},1)
  await rpc('notifications/initialized',{})
  const result=await rpc('tools/list',{},2)
  if(!Array.isArray(result.tools)||result.tools.some(t=>typeof t?.name!=='string'||!t.name.trim()))throw new ClientError('MCP 도구 목록 형식을 확인하세요.')
  if(call){
   if(!result.tools.slice(0,80).some(t=>t.name===call.name))throw new ClientError('목록에서 도구를 찾지 못했습니다.')
   signal.throwIfAborted()
   const reply=await rpc('tools/call',call,3)
   if(reply.isError||!Array.isArray(reply.content))throw new ClientError('도구 실행 결과를 확인하세요. 재시도 전에 서버 상태를 확인하세요.')
   const text=reply.content.filter(x=>x?.type==='text'&&typeof x.text==='string').map(x=>x.text).join('\n')
   return guard(text).slice(0,12000)||'텍스트 결과 없음'
  }
  return result.tools.slice(0,80).map(t=>guard(String(t.name)).slice(0,90))
 }finally{if(proc)stopTree(proc)}
}

// An explicit comparison may connect Claude to the selected local catalog.
// No user-level files are written and MCP tools are denied for the comparison.
export function claudeConfig(servers){
 const mcpServers=Object.create(null)
 for(const entry of servers.map(normalize).filter(v=>v.enabled)){
  if(!entry.address.startsWith('http:'))throw new ClientError('비교 모드에서는 HTTP 서버만 연결할 수 있습니다.')
  mcpServers[entry.name]={type:'http',url:entry.address}
 }
 return {mcpServers}
}

export function selectTool(home,root,choice){
 const server=catalog(home,root).find(s=>s.name===choice?.name)
 if(!server?.enabled||server.address!==choice.address||typeof choice.tool!=='string'||!/^[-a-zA-Z0-9_.]{1,90}$/.test(choice.tool))throw new ClientError('활성 서버와 도구를 다시 선택하세요.')
 return {...server,tool:choice.tool}
}
export function proposal(home,root,choice,args){
 const target=selectTool(home,root,choice)
 if(!args||Array.isArray(args)||typeof args!=='object'||Buffer.byteLength(JSON.stringify(args))>4096)throw new ClientError('입력값은 4KB 이내 JSON 객체여야 합니다.')
 const body=guard(JSON.stringify(args))
 const summary=['MCP 실행 · '+target.name+' / '+target.tool,target.address,root,body,'서버가 파일을 변경하거나 외부로 전송할 수 있습니다.'].join('\n')
 return {target,args:JSON.parse(body),summary,key:createHash('sha256').update(summary).digest('hex')}
}
export async function invoke(home,root,plan,request=fetch,signal){
 const target=selectTool(home,root,plan.target)
 return connect(target,authenticated(home,root,target,request),{name:target.tool,arguments:plan.args},signal)
}
