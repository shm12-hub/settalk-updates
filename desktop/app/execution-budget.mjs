import {usageOf} from './attempts.mjs'
export function requiresReview(files){
 return files.length>=4||files.some(n=>/auth|permission|security|migration|schema|billing|payment|publish|credential|session-store|\.sql$/i.test(n))
}
// Count a pending request before dispatch. No refund for an ambiguous timeout.
export function reserve(j,text,review){
 const b=j.budget
 if(!b)return
 if(!review&&j.review&&j.calls>=j.limit)throw Object.assign(Error('검수 호출을 남겨 두고 중단했어요.'),{denied:true})
 const estimate=Math.ceil(text.length/3)
 if(b.limit&&b.spent+estimate>b.limit)throw Object.assign(Error('예상 토큰 한도를 넘습니다. 완료한 결과는 유지됩니다.'),{denied:true})
 b.spent+=estimate
 let done=false
 return (output,usage)=>{
  if(done)return
  done=true
  const t=usageOf(usage)
  if(t){
   b.spent+=t.prompt_tokens+t.completion_tokens-estimate
   b.measured+=t.prompt_tokens+t.completion_tokens
  }else if(typeof output==='string'){
   b.spent+=Math.ceil(output.length/3)
   b.estimated+=estimate+Math.ceil(output.length/3)
  }else b.unknown++
 }
}
export function sessionKey(j,a,review){
 return JSON.stringify([j.id,a.id,a.provider,a.config.model,a.config.effort,review,j.edit,j.mode])
}
