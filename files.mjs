import fs from 'node:fs'
import path from 'node:path'
export function writeApproved(home,p,bucket,key){
 if(!p?.approved||!p.assist||!p.version||!p.steps?.every(t=>t.status==='완료')||p.steps.length!==6||!(/^[a-f0-9-]{36}$/.test(p.id)))return null
 const folder=path.join(home,'approved')
 const out=path.join(folder,p.id)
 // Older archives lost the two review flags. Reopen their saved copy only.
 const verified=p.steps[4]?.passed&&p.steps[5]?.passed
 if((verified||p.archived)&&fs.existsSync(path.join(out,'0-프로젝트.txt')))return out
 if(!verified)return null
 fs.mkdirSync(folder,{recursive:true,mode:0o700})
 const tmp=fs.mkdtempSync(path.join(folder,'draft-'))
 try{
  const names=['조사카드','네이버','구글','인스타그램','경영실-검수','총괄보고']
  const write=(file,text)=>fs.writeFileSync(path.join(tmp,file),'\ufeff'+text,{mode:0o600})
  for(const [i,t] of p.steps.entries())write((i+1)+'-'+names[i]+'.txt',t.output||t.text||'')
  write('0-프로젝트.txt',[p.title,'승인 시각 '+new Date(p.approved).toLocaleString('ko-KR'),'게시 전 제휴 링크와 고지를 직접 확인하세요.','참고한 공개 자료 후보',...(p.evidence?.rows||[]).map(r=>r.title+' '+r.url)].join('\n'))
  const insta=p.steps[3]
  if(insta.slides)write('카드문구.txt',insta.slides.map(v=>v.number+'장 '+v.title+'\n'+v.copy).join('\n\n'))
  if(insta.cardKey)for(let i=0;i<5;i++){
   const img=bucket.get(key+'/cards/'+insta.cardKey+'_'+i)
   if(!img)throw Error('승인 이미지 일부가 없어 저장을 보류했어요.')
   fs.writeFileSync(path.join(tmp,'card-'+(i+1)+(img.httpMetadata.contentType==='image/png'?'.png':'.jpg')),img.body,{mode:0o600})
  }
  fs.renameSync(tmp,out)
  return out
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
