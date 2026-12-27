import path from 'node:path'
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
 if(address.startsWith('http://')){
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
  fs.writeFileSync(file+'.tmp',JSON.stringify(entries.map(normalize)),{mode:0o600,flush:true})
  fs.renameSync(file+'.tmp',file)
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
 try{return await query(input,request)}
 catch(e){
  if(e?.name==='TimeoutError'||e?.name==='AbortError')throw new ClientError('MCP 응답 시간이 초과됐습니다.')
  if(e instanceof SyntaxError)throw new ClientError('MCP JSON 응답 형식을 확인하세요.')
  if(e instanceof ClientError)throw e
  throw new ClientError('MCP 서버 실행과 연결 상태를 확인하세요.')
 }
}
async function query(input,request){
 const server=normalize(input)
 if(!server.enabled)throw new ClientError('비활성 서버입니다.')
 const signal=AbortSignal.timeout(8000)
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
