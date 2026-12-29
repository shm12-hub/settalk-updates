export function webhookURL(kind,address){
 const u=new URL(address)
 const valid=kind==='slack'?/^https:\/\/hooks\.slack\.com\/services\/[\w-]+\/[\w-]+\/[\w-]+$/:kind==='discord'?/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/:null
 if(!valid?.test(u.href))throw Error('공식 웹훅 주소를 확인하세요.')
 return u.href
}
export async function sendWebhook(config,text,request=fetch){
 const r=await request(webhookURL(config.kind,config.url),{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json'},body:JSON.stringify(config.kind==='slack'?{text}:{content:text,allowed_mentions:{parse:[]}})})
 await r.body?.cancel()
 if(!r.ok)throw Error('메신저 응답 실패')
}
