import {usageOf} from './attempts.mjs'
export function requiresReview(files){
 return files.length>=4||files.some(n=>/auth|permission|security|migration|schema|billing|payment|publish|credential|session|database|sqlite|(?:^|[/_.-])db(?:[/_.-]|$)|mailer|webhook|notification|smtp|dispatch|checkout|oauth|권한|결제|발송|\.sql$/i.test(n))
}
// Use the same minimum for the status response and for the retry command.
// A saved candidate skips writing. A rejected one needs a new draft and review.
// A 7.0 crash could occur after writing the final round but before approval.
export function interruptedFinalRound(j){
 return !!(j.after&&j.checked&&(!j.review||j.reviewedHash&&j.reviewedHash===j.candidateHash)&&
  (j.rounds.at(-1)?.pass||j.rounds.at(-1)?.manual)&&/^(5F 검수|6F 비서실|7F 결재 대기)/.test(j.events?.at(-1)||''))
}
export function pendingCalls(j){
 if(j.policy==='plan')return {writing:1,reviewing:0,required:1}
 const pending=j.tasks?.filter(t=>!t.note).length??0
 const writing=j.after?0:1+pending
 const reviewing=j.review&&(!j.after||!j.reviewedHash||j.reviewedHash!==j.candidateHash)?1:0
 return {writing,reviewing,required:writing+reviewing}
}
export function retryBlock(j){
 if(j.validationExhausted)return '검사 실패를 수정할 수 있는 한도를 모두 사용했습니다. 수정안과 검사 기록을 보관합니다.'
 if(j.rounds.length>=j.maxRounds&&!interruptedFinalRound(j))return '보완 한도에 도달했습니다. 새 작업으로 시작하세요.'
 const remaining=j.limit-j.calls
 const {reviewing,required}=pendingCalls(j)
 if(required>0&&remaining<=0)return '이번 작업의 호출 한도에 도달했습니다. 새 작업으로 시작하세요.'
 if(required>0&&j.budget?.limit&&j.budget.spent>=j.budget.limit)return '예상 토큰 한도에 도달했습니다. 새 작업으로 시작하세요.'
 if(required>0&&j.budget?.limit&&j.budget.blockedEstimate>j.budget.limit-j.budget.spent)
  return '직전 요청의 예상 입력량이 남은 토큰 한도보다 큽니다. 새 작업에서 토큰 한도 또는 자료 범위를 조정하세요.'
 if(remaining<required){
  const reason=reviewing?'수정과 독립 검토':'남은 업무와 통합'
  return reason+'에 최소 '+required+'회가 필요하지만 '+remaining+'회 남았습니다. 새 작업에서 호출 한도를 선택하세요.'
 }
 return ''
}
// Count a pending request before dispatch. No refund for an ambiguous timeout.
export function reserve(j,text,review,firstInput=true){
 const b=j.budget
 if(!b)return
 if(!review&&j.review&&j.calls>=j.limit-1)throw Object.assign(Error('검수 호출을 남겨 두고 중단했어요.'),{denied:true})
 if(j.calls>=j.limit)throw Object.assign(Error('이번 작업의 호출 한도에 도달했어요.'),{denied:true})
 const estimate=Math.ceil(text.length/3)
 if(b.limit&&b.spent+estimate>b.limit){
  if(firstInput)b.blockedEstimate=estimate
  throw Object.assign(Error('예상 토큰 한도를 넘습니다. 완료한 결과는 유지됩니다.'),{denied:true})
 }
 delete b.blockedEstimate
 b.spent+=estimate
 b.pending=(b.pending||0)+1
 let done=false
 return (output,usage,notSent=false)=>{
  if(done)return
  done=true
  b.pending--
  if(notSent){b.spent-=estimate;return}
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
export function sessionKey(j,a,review,office){
 return JSON.stringify([office,j.root,j.commit,j.policy,j.permissionVersion,a.accountId,j.id,a.id,a.provider,a.config.model,a.config.effort,review,j.edit,j.mode])
}
