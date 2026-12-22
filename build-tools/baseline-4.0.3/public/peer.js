// The server authenticates the author from the existing employee ticket.
function peerRoom(s){
 const data=s.huddle
 let panel=$('peerRoom')
 if(!data||s.off){if(panel)panel.hidden=true;return}
 if(!panel){
  panel=put(document.createElement('div'),'section','');panel.id='peerRoom';$('chat').before(panel)
  put(panel,'h2','직원 간 협업')
  put(panel,'p','').id='peerGuide'
  put(panel,'div','').id='opsBoard'
  put(panel,'p','동료에게 직접 질문하거나 업무를 요청하세요. 대표도 대화를 볼 수 있어요. 업무 답변에 /질문 @직원이름 내용을 입력하면 동료의 답변을 받은 뒤 최종안을 작성할 수 있습니다.')
  const form=put(panel,'form',''),to=put(form,'select',''),text=put(form,'textarea','')
  to.id='peerTo';to.required=true;to.setAttribute('aria-label','협업할 직원')
  text.required=true;text.rows=3;text.maxLength=1400;text.placeholder='요청 내용과 필요한 결과';text.setAttribute('aria-label','동료에게 보낼 내용')
  const note=put(form,'small',''),send=put(form,'button','동료에게 요청')
  form.onsubmit=async e=>{
   e.preventDefault();send.disabled=true
   try{await api('room-ask',{to:to.value,text:text.value,thread:form.dataset.thread||''});text.value='';form.dataset.thread='';note.textContent='업무함에 전달했습니다.';await read()}
   catch(err){note.textContent=err.message}finally{send.disabled=false}
  }
  put(panel,'div','').id='peerFeed'
 }
 panel.hidden=false
 $('peerGuide').textContent=data.staff.find(a=>a.id===s.id)?.mandate||''
 const board=data.board,ops=$('opsBoard')
 const version=JSON.stringify(board)
 if(version!==ops.dataset.version&&!ops.querySelector('textarea:focus')){
  ops.dataset.version=version;ops.replaceChildren()
  if(board){
   put(ops,'h3','경영 · 검수 현황 / '+board.title)
   for(const [i,t] of board.steps.entries()){
    const box=put(ops,'details','')
    put(box,'summary',t.name+' · '+t.lead+' · '+t.status)
    if(t.output||t.issue)put(box,'pre',t.output||t.issue)
    if(!board.approved&&i<=3&&t.status!=='대기'){
     const reason=put(box,'textarea','');reason.placeholder='수정할 내용과 근거';reason.maxLength=1200
     const button=put(box,'button','담당 팀에 수정 요청')
     button.onclick=async()=>{
      if(!reason.value.trim())return
      button.disabled=true
      try{await api('room-return',{project:board.id,index:i,request:t.request,reason:reason.value});await read()}
      catch(e){$('alert').textContent=e.message}finally{button.disabled=false}
     }
    }
   }
  }
 }
 const to=$('peerTo'),key=JSON.stringify(data.staff.map(a=>[a.id,a.name]))
 if(to.dataset.key!==key){
  const old=to.value;to.dataset.key=key;to.replaceChildren(new Option('직원 선택',''))
  for(const person of data.staff)if(person.id!==s.id)to.add(new Option(person.name+' · '+person.role,person.id))
  to.value=old
 }
 const feed=$('peerFeed'),stamp=JSON.stringify(data.messages.map(m=>[m.id,m.status,m.answered]))
 if(feed.dataset.key===stamp)return
 const expanded=new Set([...feed.querySelectorAll('details[open]')].map(d=>d.dataset.id))
 feed.dataset.key=stamp;feed.replaceChildren()
 for(const m of data.messages.slice().reverse()){
  const box=put(feed,'details','');box.dataset.id=m.id;box.open=expanded.has(m.id)
  put(box,'summary',m.by+' → '+m.recipient+' · '+m.status)
  put(box,'pre',m.body)
  if(m.reply)put(box,'pre',m.recipient+' · '+m.reply)
  const other=m.from===s.id?m.to:m.from
  if(other!=='me'&&data.staff.some(a=>a.id===other)){
   const b=put(box,'button','이어서 질문')
   b.onclick=()=>{to.value=other;to.form.dataset.thread=m.id;to.form.querySelector('small').textContent='참고 대화 · '+m.body.slice(0,40);to.form.querySelector('textarea').focus()}
  }
 }
}
