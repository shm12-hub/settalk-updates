const info=document.querySelector('#info'),save=document.querySelector('#save')
async function read(op){
 const r=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-SetTalk-Action':'personal-export'},body:'{}',cache:'no-store'})
 if(!r.ok)throw Error('기존 사무실에 로그인한 뒤 이 페이지를 다시 열어 주세요.')
 return r.json()
}
read('state').then(s=>{
 if(s.me!=='me')throw Error('사무실 대표 계정으로 로그인하세요.')
 info.textContent=s.title+' · '+s.officeCode+' · 직원 '+s.team.length+'명 · 대화 '+s.log.length+'건'
 save.disabled=false
 save.onclick=async()=>{
  save.disabled=true
  try{
   const data=await read('export')
   if(data.room!==s.officeCode)throw Error('계정이 변경됐어요. 다시 열어 주세요.')
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
   a.download='SetTalk-'+data.room+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   info.textContent='저장한 파일을 개인용 셋톡에서 불러오세요.'
  }catch(e){info.textContent=e.message}finally{save.disabled=false}
 }
}).catch(e=>info.textContent=e.message)
