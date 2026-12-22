// Reply time is independent of presence, inbox reads and the external scheduler.
function replyPeriod(a){
 if(!a||a.kind!=='guest'||!['browser','dot'].includes(a.provider)||a.chatVersion)return 0
 const name=(a.initialName||a.officeName||a.name||'').toLowerCase().replace(/[\s·_-]/g,'')
 if(a.provider==='dot'||/^(dot|닷|도트|muse|뮤즈|pickle|피클)$/.test(name))return 30
 if(/^(네이버|naver)?(버드|bird)$/.test(name))return 15
 return /^(gemini|제미나이)(에이전트|agent)?$/.test(name)?60:0
}
function replyAge(at,now){
 if(!at)return '기록 없음'
 const d=new Date(at+32400000),pad=n=>String(n).padStart(2,'0')
 return (d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일 '+pad(d.getUTCHours())+'시 '+pad(d.getUTCMinutes())+'분'
}
let replyKey=''
function paintReplies(){
 const watch=$('replyWatch')
 if(!watch||!state)return
 const people=team.filter(a=>a.kind==='guest'&&(replyPeriod(a)||a.lastReplyAt)).sort((a,b)=>(b.lastReplyAt||0)-(a.lastReplyAt||0))
 const rows=people.map(a=>{
  const at=a.lastReplyAt,age=replyAge(at,state.now),period=replyPeriod(a)
  const exact=at?new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false})+' (한국 시간)':'답장 기록 없음'
  return {a,age,exact,period}
 })
 for(const el of document.querySelectorAll('[data-reply-age]')){
  const row=rows.find(r=>r.a.id===el.dataset.replyAge)
  if(row){
   const str='마지막 답장 '+row.age
   if(el.textContent!==str)el.textContent=str
   el.title=row.exact
  }
 }
 const list=rows.filter(r=>!dm||dm===r.a.id)
 const key=JSON.stringify([dm,list.map(r=>[r.a.id,r.a.name,r.a.lastReplyAt,r.age,r.period])])
 if(key!==replyKey){
  replyKey=key
  watch.hidden=!list.length
  const box=$('replyRows')
  box.replaceChildren()
  for(const {a,age,exact,period} of list){
   const row=put(box,'div','','replyLine')
   row.title=exact
   put(row,'b',a.name)
   put(row,'time',age)

  }
 }
 for(const seat of document.querySelectorAll('#seats [data-i]')){
  const member=visibleTeam[+seat.dataset.i]
  const row=rows.find(r=>r.a.id===member?.id)
  if(!row)continue
  const tag=seat.querySelector('span')
  if(tag)tag.title=seat.getAttribute('aria-label')+' · 마지막 답장 '+row.age+' · '+row.exact
 }
}
