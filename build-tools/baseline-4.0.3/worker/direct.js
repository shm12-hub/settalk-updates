const vendors={
 gpt:['OpenAI','https://api.openai.com/v1/','gpt-5-mini',0],
 codex:['Codex','https://api.openai.com/v1/','gpt-5.3-codex',2],
 gemini:['Gemini','https://generativelanguage.googleapis.com/v1beta/','gemini-3.5-flash',4],
 claude:['Claude','https://api.anthropic.com/v1/','claude-sonnet-4-6',3]
}
export async function direct(d,run){
 const {provider,key,model}=d
 if(!Object.hasOwn(vendors,provider)||typeof key!=='string'||!/^\S{16,512}$/.test(key)||typeof model!=='string'||!/^[-\w.]{2,80}$/.test(model)||model.includes('..'))throw Error('서비스와 키, 모델 ID를 확인해 주세요.')
 const [name,base,,pic]=vendors[provider],google=provider==='gemini',claude=provider==='claude'
 if(run&&(d.confirm!=='one-request'||typeof d.text!=='string'||!d.text.trim()||d.text.length>3000))throw Error('업무 내용과 이번 1회 실행을 확인해 주세요.')
 const headers=google?{'x-goog-api-key':key}:claude?{'x-api-key':key,'anthropic-version':'2023-06-01'}:{Authorization:'Bearer '+key}
 const path=!run?'models/'+model:google?'models/'+model+':generateContent':claude?'messages':'responses'
 const body=!run?undefined:google?{contents:[{parts:[{text:d.text}]}],generationConfig:{maxOutputTokens:4096}}:claude?{model,max_tokens:4096,messages:[{role:'user',content:d.text}]}:{model,input:d.text,max_output_tokens:4096,store:false}
 let res,data
 try{
  res=await fetch(base+path,{method:run?'POST':'GET',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(run?110000:15000)})
  if(res.ok)data=await res.json()
 }catch{throw Error(run?'응답을 확인하지 못했어요. 중복 과금을 피하려면 사용 내역을 확인하세요.':'연결을 확인하지 못했어요.')}
 if(!res.ok)throw Error(res.status===429?'사용 한도 또는 요청 제한을 확인하세요.':res.status>=500?'서비스가 응답하지 않아요. 자동 재시도하지 않습니다.':'API 키, 모델 ID, 사용 권한과 결제 설정을 확인해 주세요.')
 if(!run){
  if(!(google?data?.name:data?.id))throw Error('모델 조회에 실패했습니다.')
  return {model}
 }
 const parts=google?data.candidates?.[0]?.content?.parts?.filter(p=>!p.thought):claude?data.content:data.output?.filter(o=>o.type==='message').flatMap(o=>o.content)
 const result=parts?.map(p=>p?.text).filter(Boolean).join('\n').trim()
 if(!result)throw Error('텍스트 응답이 없습니다. 사용 내역을 확인하세요.')
 const limited=result.length>18000||data.status==='incomplete'||data.stop_reason==='max_tokens'||data.candidates?.[0]?.finishReason==='MAX_TOKENS'
 return {model,name,pic,result:result.slice(0,18000)+(limited?'\n[출력 한도에 도달했습니다.]':'')}
}
