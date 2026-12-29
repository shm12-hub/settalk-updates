import {readStream} from './stream.mjs'
import {spawn} from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import stopTree from '../process-tree.cjs'
import {guard} from '../sensitive.mjs'

class ClientError extends Error {}
export const adapters={
 claude:model=>['-p','--model',model,'--tools','','--strict-mcp-config','--no-session-persistence','--disable-slash-commands','--output-format','text'],
 gemini:model=>['-m',model,'--approval-mode','plan','--policy','deny.toml','--output-format','text','-p','입력된 요청에 텍스트로만 답하세요.'],
 opencode:model=>['run','--model',model,'--format','json'],
 ollama:11434,studio:1234
}
export function modelSpec(input){
 const {provider,model}=input||{}
 if(!Object.hasOwn(adapters,provider)||typeof model!=='string'||!/^[\w][\w.:/-]{0,90}$/.test(model)||model.includes('..'))throw new ClientError('모델 이름을 확인하세요.')
 return {provider,model}
}
export function limitedStream(stream,limit=192000){
 return (async()=>{
  let size=0;const all=[]
  for await(const chunk of stream){
   if((size+=chunk.length)>limit)throw new ClientError('응답이 너무 큽니다.')
   all.push(Buffer.from(chunk))
  }
  return Buffer.concat(all).toString('utf8')
 })()
}
export function executable(name){
 for(const folder of process.env.PATH.split(path.delimiter).filter(path.isAbsolute)){
  const file=path.join(folder,name+(process.platform==='win32'?'.exe':''))
  if(fs.statSync(file,{throwIfNoEntry:false})?.isFile())return file
  if(process.platform==='win32'&&name==='gemini'){
   const script=path.join(folder,'node_modules/@google/gemini-cli/dist/index.js')
   if(fs.existsSync(script))return script
  }
 }
 throw new ClientError(name+' 실행 파일을 찾지 못했습니다.')
}
export function childEnv(){
 return Object.fromEntries(Object.entries(process.env).filter(([key])=>/^(PATH|HOME|USERPROFILE|LOCALAPPDATA|APPDATA|SYSTEMROOT|TMP|TEMP|LANG)$/i.test(key)))
}
async function cli(name,args,prompt,cwd,signal,events){
 const exe=executable(name)
 const env=childEnv()
 if(name==='opencode')Object.assign(env,{OPENCODE_CONFIG_CONTENT:JSON.stringify({permission:{'*':'deny'},mcp:{},share:'disabled'}),OPENCODE_DISABLE_AUTOUPDATE:'1'})
 if(name==='gemini')fs.writeFileSync(path.join(cwd,'deny.toml'),'[[rule]]\ntoolName = "*"\ndecision = "deny"\npriority = 999\n')
 const js=exe.endsWith('.js')
 const child=spawn(js?process.execPath:exe,js?[exe,...args]:args,{cwd,env,shell:false,windowsHide:true,stdio:['pipe','pipe','pipe']})
 let diagnostic=""
 child.stderr.on("data",b=>{diagnostic=(diagnostic+b).slice(-2048)})
 const stop=()=>stopTree(child)
 signal.addEventListener('abort',stop,{once:true})
 try{
  const closed=new Promise((yes,no)=>{child.once('error',no);child.once('close',n=>n===0?yes():no(Error(/unknown option|unrecognized option|invalid choice/i.test(diagnostic)?'unsupported format':'CLI 응답 실패')))})
  child.stdin.on('error',()=>{});child.stdin.end(prompt)
  const [output]=await Promise.all([events?readStream(child.stdout,name,events):limitedStream(child.stdout),closed])
  if(events||name!=='opencode')return output
  return output.split('\n').map(line=>{try{const v=JSON.parse(line);return v.type==='text'?v.part.text:''}catch{return ''}}).join('')
 }finally{signal.removeEventListener('abort',stop);stop()}
}
export async function visionCLI(input,prompt,images,paths,dir,run=cli){
 const {provider,model}=modelSpec(input)
 if(!['claude','gemini'].includes(provider))throw new ClientError('이미지 입력을 지원하지 않는 직원입니다.')
 const args=adapters[provider](model)
 let stdin=''
 if(provider==='claude'){
  args[args.indexOf('--output-format')+1]='stream-json'
  args.push('--verbose','--input-format','stream-json')
  const content=images.map(url=>({type:'image',source:{type:'base64',media_type:url.slice(5,url.indexOf(';')),data:url.split(',')[1]}}))
  content.push({type:'text',text:prompt})
  stdin=JSON.stringify({type:'user',message:{role:'user',content}})+'\n'
 }else{
  args[args.length-1]=paths.map(file=>'@'+path.basename(file)).join(' ')+' '+prompt
 }
 try{
  let text=await run(provider,args,stdin,dir,AbortSignal.timeout(120000))
  if(provider==='claude'){
   const result=text.trim().split('\n').map(line=>{try{return JSON.parse(line)}catch{return null}}).findLast(v=>v?.type==='result')
   if(!result||result.is_error)throw Error()
   text=result.result
  }
  if(!text?.trim())throw Error()
  return guard(text.trim())
 }catch{throw Error('이미지 처리 실패 · 직원 로그인과 이미지 지원 모델, CLI 버전을 확인하세요.')}
}

async function requestModel(input,prompt,{run=cli,request=fetch,signal=AbortSignal.timeout(120000),mcp,onDelta,onStage,onUsage,images}={}){
 const {provider,model}=modelSpec(input),adapter=adapters[provider]
 if(typeof prompt!=='string'||!guard(prompt).trim()||prompt.length>120000)throw new ClientError('요청 범위를 확인하세요.')
 signal.throwIfAborted()
 onStage?.('응답 대기')
 let text
 if(typeof adapter==='number'){
  const r=await request('http://127.0.0.1:'+adapter+'/v1/chat/completions',{method:'POST',body:JSON.stringify({model,messages:[{role:'user',content:images?.length?[{type:'text',text:prompt},...images.map(url=>({type:'image_url',image_url:{url}}))]:prompt}],stream:!!onDelta}),headers:{'Content-Type':'application/json'},redirect:'error',signal})
  if(!r.ok){
   await r.body?.cancel().catch(()=>{})
   throw new ClientError(r.status===429?'로컬 모델 사용량 한도에 도달했습니다.':r.status===404?'모델 이름과 로컬 서버 경로를 확인하세요.':'로컬 모델 연결 실패')
  }
  try{text=onDelta?await readStream(r.body,"local",{onDelta,onStage,onUsage}):JSON.parse(await limitedStream(r.body)).choices?.[0]?.message?.content}
  catch(e){if(e instanceof SyntaxError)throw new ClientError('로컬 모델의 JSON 응답을 확인하세요.');throw e}
 }else{
  const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'settalk-provider-'))
  try{
   const args=adapter(model)
   if(provider==='claude'&&mcp){
    const config=path.join(cwd,'mcp.json')
    fs.writeFileSync(config,JSON.stringify(mcp),{mode:0o600,flag:'wx'})
    args.push('--mcp-config',config,'--permission-mode','dontAsk','--disallowedTools','mcp__*')
   }
   if(images?.length)throw new ClientError('이미지는 비전 지원 로컬 모델을 선택하세요.')
   let sent=false
   const events=onDelta?{onDelta:s=>{sent=true;onDelta(s)},onStage,onUsage}:undefined
   const stream=provider==='claude'&&events
   const flags=stream?[...args,'--verbose','--include-partial-messages']:args
   if(stream)flags[flags.indexOf('--output-format')+1]='stream-json'
   try{text=await run(provider,flags,prompt,cwd,signal,events)}
   catch(e){
    if(!stream||sent||signal.aborted||e.message!=='unsupported format')throw e
    text=await run(provider,args,prompt,cwd,signal)
    onDelta(guard(text))
   }
  }finally{fs.rmSync(cwd,{recursive:true,force:true,maxRetries:3})}
 }
 if(typeof text!=='string'||!text.trim())throw new ClientError('빈 응답')
 return guard(text.trim())
}
const knownErrors=new WeakSet()
export async function respond(input,prompt,options){
 try{return await requestModel(input,prompt,options)}
 catch(e){
  const reason=options?.signal?.reason?.name||e?.name
  const message=reason==='TimeoutError'?'모델 응답 시간이 초과됐습니다.':
   reason==='AbortError'||options?.signal?.aborted?'모델 요청이 중단됐습니다.':
   e instanceof ClientError?e.message:'모델 서버 실행과 연결 상태를 확인하세요.'
  const error=Error(message);knownErrors.add(error);throw error
 }
}
export async function compare(specs,text,options){
 if(!Array.isArray(specs)||specs.length!==2||typeof text!=='string'||text.length>12000)throw new ClientError('비교 요청을 확인하세요.')
 const pair=specs.map(modelSpec)
 if(JSON.stringify(pair[0])===JSON.stringify(pair[1]))throw new ClientError('서로 다른 모델을 선택하세요.')
 return Promise.all(pair.map(async spec=>{
  try{return {...spec,text:(await (options?.dispatch?options.dispatch(spec):respond(spec,text,options))).slice(0,16000)}}
  catch(e){return {...spec,error:knownErrors.has(e)?e.message:e?.category==='deskLimit'?'하루 배정 한도에 도달했습니다.':'모델 연결과 로그인 상태를 확인하세요.'}}
 }))
}
