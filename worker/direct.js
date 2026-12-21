const vendors={
 deepseek:['DeepSeek', 'https://api.deepseek.com/', 'deepseek-flash', 4],
 groq:['Groq', 'https://api.groq.com/openai/v1/', 'llama-3.3-70b-versatile', 2],
 mistral:['Mistral', 'https://api.mistral.ai/v1/', 'mistral-small-latest', 3],
 xai:['Grok', 'https://api.x.ai/v1/', 'grok-4.7', 0],
 gpt:['OpenAI','https://api.openai.com/v1/','gpt-5-mini',0],
 codex:['Codex','https://api.openai.com/v1/','gpt-5.3-codex',2],
 gemini:['Gemini','https://generativelanguage.googleapis.com/v1beta/','gemini-3.5-flash',4],
 claude:['Claude','https://api.anthropic.com/v1/','claude-sonnet-4-6',3]
}
function connection({provider,key}){
 if(!Object.hasOwn(vendors,provider)||typeof key!=='string'||!/^[!-~]{16,512}$/.test(key))throw Error('서비스와 API 키를 확인해 주세요.')
 const [name,base,,pic]=vendors[provider],google=provider==='gemini',claude=provider==='claude'
 const headers=google?{'x-goog-api-key':key}:claude?{'x-api-key':key,'anthropic-version':'2023-06-01'}:{Authorization:'Bearer '+key}
 return {name,base,pic,google,claude,headers,chat:['deepseek','groq','mistral'].includes(provider)}
}
function validModel(id,chat){
 return typeof id==='string'&&id.length>=2&&id.length<=80&&!id.includes('..')&&
  (chat?/^[\w-][\w.-]*(?:\/[\w-][\w.-]*)?$/:/^[\w-][\w.-]*$/).test(id)
}
export async function listModels(d){
 const {base,google,claude,chat,headers}=connection(d)
 const ids=new Set(),signal=AbortSignal.timeout(15000)
 let cursor=''
 try{
  for(let page=0;page<4;page++){
   const url=new URL('models',base)
   if(google)url.searchParams.set('pageSize','200')
   if(claude)url.searchParams.set('limit','100')
   if(cursor)url.searchParams.set(google?'pageToken':'after_id',cursor)
   const res=await fetch(url,{method:'GET',headers,signal,redirect:'error'})
   if(!res.ok)throw Error()
   const body=await res.json()
   for(const item of (google?body.models:body.data)){
    if(google&&!item?.supportedGenerationMethods?.includes('generateContent'))continue
    const id=google?item.name?.replace(/^models\//,''):item?.id
    if(validModel(id,chat))ids.add(id)
   }
   cursor=google?body.nextPageToken:claude&&body.has_more?body.last_id:null
   if(typeof cursor!=='string'||!cursor||ids.size>=500)break
  }
 }catch{throw Error('모델 목록을 불러오지 못했어요. 키와 권한을 확인하거나 ID를 입력하세요.')}
 if(!ids.size)throw Error('조회된 모델이 없어요. 모델 ID를 직접 입력하세요.')
 return {models:[...ids].slice(0,500).sort()}
}
export async function direct(d,run){
 const {model}=d
 const {name,base,pic,google,claude,headers,chat}=connection(d)
 if(!validModel(model,chat))throw Error('모델 ID를 확인해 주세요.')
 if(run&&(d.confirm!=='one-request'||typeof d.text!=='string'||!d.text.trim()||d.text.length>3000))throw Error('업무 내용과 이번 1회 실행을 확인해 주세요.')
 const path=!run?(chat?'models':'models/'+model):chat?'chat/completions':google?'models/'+model+':generateContent':claude?'messages':'responses'
 const body=!run?undefined:google?{contents:[{parts:[{text:d.text}]}],generationConfig:{maxOutputTokens:4096}}:(claude||chat)?{model,max_tokens:4096,messages:[{role:'user',content:d.text}]}:{model,input:d.text,max_output_tokens:4096,store:false}
 let res,data
 try{
  res=await fetch(base+path,{method:run?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(run?110000:15000)})
  if(res.ok)data=await res.json()
 }catch{throw Error(run?'응답을 확인하지 못했어요. 중복 과금을 피하려면 사용 내역을 확인하세요.':'연결을 확인하지 못했어요.')}
 if(!res.ok)throw Error(res.status===429?'사용 한도 또는 요청 제한을 확인하세요.':res.status>=500?'서비스가 응답하지 않아요. 자동 재시도하지 않습니다.':'API 키, 모델 ID, 사용 권한과 결제 설정을 확인해 주세요.')
 if(!run){
  if(chat&&!data?.data?.some(x=>x.id===model||x.aliases?.includes(model)))throw Error('지원 모델 목록에서 ID를 찾을 수 없어요.')
  if(!chat&&!(google?data?.name:data?.id))throw Error('모델 조회에 실패했습니다.')
  return {model}
 }
 const content=data.choices?.[0]?.message?.content
 const parts=chat?(Array.isArray(content)?content:[{text:content}]):google?data.candidates?.[0]?.content?.parts?.filter(p=>!p.thought):claude?data.content:data.output?.filter(o=>o.type==='message').flatMap(o=>o.content)
 const result=parts?.map(p=>typeof p==='string'?p:p?.text).filter(x=>typeof x==='string'&&x).join('\n').trim()
 if(!result)throw Error('텍스트 응답이 없습니다. 사용 내역을 확인하세요.')
 const limited=data.choices?.[0]?.finish_reason==='length'||result.length>18000||data.status==='incomplete'||data.stop_reason==='max_tokens'||data.candidates?.[0]?.finishReason==='MAX_TOKENS'
 return {model,name,pic,result:result.slice(0,18000)+(limited?'\n[출력 한도에 도달했습니다.]':'')}
}
