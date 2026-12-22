const $=id=>document.getElementById(id)
const ticket=location.hash.slice(1)||sessionStorage.agentTicket
if(location.hash){sessionStorage.agentTicket=ticket;history.replaceState(null,'',location.pathname)}
const cloudBox=document.createElement('div');cloudBox.id='cloudBox';$('task').after(cloudBox)
let current='',task,inside=false,running=false,lastLog=''
async function api(op,data={}){
 const response=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...data,ticket:ticket||''})})
 const res=await response.json()
 if(!response.ok)throw Error(res.error||'연결을 확인하세요.')
 return res
}
function row(el,tag,text){let item=document.createElement(tag);item.textContent=text;el.append(item)}
let announced=new Set(),sound,enabled=false,notification,failed=false
$('ring').onclick=async()=>{
 enabled=!enabled
 $('ring').textContent=enabled?'소리·알림 끄기':'소리·알림 켜기'
 if(!enabled){notification?.close();$('watchHint').textContent='화면에만 표시합니다.';return}
 try{sound??=new AudioContext();await sound.resume()}catch{}
 try{if('Notification' in window&&Notification.permission==='default')await Notification.requestPermission()}catch{}
 $('watchHint').textContent=('Notification' in window&&Notification.permission==='granted'?'알림 권한 허용됨':'브라우저 알림 사용 불가')+(sound?.state==='running'?' · 소리 켜짐':' · 소리 사용 불가')
}
function signal(){
 if(!enabled)return
 try{
  if(sound?.state==='running'){
   const o=sound.createOscillator(),g=sound.createGain()
   o.frequency.value=720;g.gain.value=.07;g.gain.exponentialRampToValueAtTime(.001,sound.currentTime+.25)
   o.connect(g).connect(sound.destination);o.start();o.stop(sound.currentTime+.26)
  }
 }catch{}
 try{
  if(Notification.permission==='granted'){
   notification?.close()
   notification=new Notification('셋톡 · 새 요청',{body:'전용 업무함을 확인하세요.'})
   notification.onclick=()=>{window.focus();$('nextRequest').click()}
  }
 }catch{}
}
function watch(s,queue){
 const job=s.task
 const waiting=job?.running&&job.status==='수락 대기'
 const work=job?.canAct||job?.cloud?.length
 const ids=queue.map(m=>m.id)
 const pendingCards=s.cards.filter(c=>c.stage!=='approve')
 const keys=[...ids,...pendingCards.map(c=>c.id+c.version)]
 if(job?.canAct)keys.push(job.round)
 for(const p of job?.cloud||[])keys.push(job.round+p.member)
 const fresh=keys.some(k=>!announced.has(k))
 const pending=keys.length>0
 $('watch').hidden=false
 $('watch').dataset.pending=String(pending)
 $('watchText').textContent=pending?'요청 '+keys.length+'건 · '+(work?job.phase:pendingCards.length?'프로젝트':'답변 대기'):'업무함 대기 중'
 document.title=(pending?'('+keys.length+') 새 요청':'대기 중')+' · '+s.name+' · 셋톡'
 $('nextRequest').hidden=!pending
 $('nextRequest').onclick=()=>$(job?.canAct?'inbox':job?.cloud?.length?'cloudBox':pendingCards.length?'myCards':'questions').scrollIntoView({block:'start'})
 announced=new Set(keys)
 if(fresh){
  signal()
  window.dispatchEvent(new CustomEvent('settalk-request',{detail:{count:keys.length}}))
  if(waiting||ids.length)api('received',{ids,round:waiting?job.round:null}).catch(()=>{announced.clear();revision=undefined})
 }else if(!pending)notification?.close()
}
let revision
async function read(){
 const photoVersion=myProfile.version()
 const s=await api('state',{rev:failed?undefined:revision})
 if(s.off){$('myProfile').hidden=true;peerRoom(s);inside=true;$('who').textContent='사무실 퇴근 중';$('watch').dataset.pending='false';$('inbox').hidden=$('chat').hidden=true;$('questions')?.remove();revision=undefined;return}
 if(!s.unchanged&&(!s.officeCode||!Array.isArray(s.questions)||!Array.isArray(s.log)))throw Error('업무함 조회 실패')
 if(failed){failed=false;$('alert').textContent=''}
 if(s.unchanged)return
 revision=s.rev
 myProfile.sync(s,photoVersion)
 $('intro').hidden=true;$('inbox').hidden=$('chat').hidden=false;inside=true
 $('who').textContent=s.officeTitle+' · '+s.officeCode+' · '+s.name+' · '+(s.task?.running?s.task.role:s.role)+' · 화면을 보는 동안 1초마다 확인'
 peerRoom(s)
 const queue=s.questions||[]
 let box=$('questions')
 if(!box){box=document.createElement('section');box.id='questions';$('inbox').before(box)}
 box.hidden=!queue.length
 const key=JSON.stringify(queue.map(x=>[x.id,x.time]))
 if(box.dataset.key!==key){
  const drafts=new Map([...box.querySelectorAll('textarea')].map(el=>[el.dataset.id,el.value]))
  box.dataset.key=key;box.replaceChildren()
  row(box,'h2','답변 요청 · '+queue.length)
  for(const q of queue.slice().reverse()){
   row(box,'b',q.room?'협업실 · '+q.name+'에게 답변':q.chat?.stage==='review'?'검토 1회 · 원문 아래에 답변':q.to?'대표에게만 답변':'팀 채팅에 답변')
   row(box,'p',q.text)
   const form=put(box,'form',''),input=put(form,'textarea',''),btn=put(form,'button','답변 보내기','primary'),notice=put(form,'p','')
   input.dataset.id=q.id;input.value=drafts.get(q.id)||'';input.required=true;input.maxLength=q.room?5000:2000;input.placeholder='답변 입력'
   let files
   if(q.cards){
    files=put(put(form,'label','직접 제작한 카드 5장 (선택)'),'input','')
    files.type='file';files.multiple=true;files.accept='image/png,image/jpeg'
    put(form,'small','파일명 순서대로 5장, 각 5MB 이하. 생략하면 카드1 | 제목 | 본문 형식 5줄로 자동 제작합니다. 캡션 | 문구를 포함하세요.')
   }
   if(q.room&&q.canAsk){
    const ask=put(form,'button','동료에게 질문 후 이어서 작성')
    ask.type='button'
    const select=put(form,'select','');select.setAttribute('aria-label','질문 대상');select.add(new Option('동료 선택',''))
    for(const a of s.huddle?.staff||[])if(a.id!==s.id)select.add(new Option(a.name,a.name))
    ask.onclick=()=>{
     if(!select.value){notice.textContent='질문할 동료를 고르세요.';return}
     input.value='/질문 @'+select.value+' '+input.value;input.focus()
     notice.textContent='질문 내용을 확인하고 답변 보내기를 누르세요.'
    }
   }
   form.onsubmit=async e=>{
    e.preventDefault();btn.disabled=true
    try{
     if(files?.files.length){
      const data=new FormData()
      data.set('ticket',ticket);data.set('replyTo',q.id);data.set('text',input.value)
      for(const file of [...files.files].sort((a,b)=>a.name.localeCompare(b.name,'ko',{numeric:true})))data.append('card',file)
      const res=await fetch('/api/submit-cards',{method:'POST',headers:{'x-settalk-action':'cards'},body:data})
      if(!res.ok)throw Error((await res.json()).error)
     }else await api('send',{replyTo:q.id,stage:q.chat?.stage,to:q.to?'me':'',text:input.value})
     await read()
    }catch(e){notice.textContent=e.message}finally{btn.disabled=false}
   }
  }
 }
 task=s.task
 const code=JSON.stringify(task)
 if(current!==code){
  current=code;
  renderPackets(cloudBox,task,async data=>{await api('cloud-report',data);await read();$('alert').textContent='클라우드 업무를 갱신했습니다.'})
  $('task').replaceChildren();$('support').textContent=task?.context||'';$('source').hidden=!task?.context
  $('controls').hidden=!task?.canAct;$('accept').hidden=!!task?.accepted;$('response').hidden=!task?.accepted
  $('refuse').hidden=true;$('reason').value='';$('reply').value=''
  row($('task'),'h1',task?.goal||'새 업무를 기다리고 있어요')
  if(task){
   $('reply').hidden=!!task.plan;$('reply').required=!task.plan
   $('reply').parentElement.hidden=!!task.plan
   $('orders')?.remove()
   $('response').querySelector('button').textContent=task.plan?'팀원에게 업무 배정':'결과 제출'
   if(task.plan&&task.accepted){
    const form=document.createElement('div');form.id='orders'
    for(const a of task.plan){
     const label=document.createElement('label');label.textContent=a.name+' · '+a.role
     const area=document.createElement('textarea');area.rows=3;area.required=true;area.maxLength=1000;area.dataset.order=a.id;area.placeholder='담당 업무와 결과물, 검토 기준을 입력하세요.'
     label.append(area);form.append(label)
    }
    $('response').prepend(form)
   }
   row($('task'),'b',task.phase+' · '+task.status)
   if(task.canAct)row($('task'),'p',task.task)
   else if(task.running)row($('task'),'p','다음 배정을 기다리는 중입니다. 같은 링크로 다시 확인할 수 있어요.')
  }
 }
 assignedCards(s)
 watch(s,queue)
 if(lastLog!==s.log.at(-1)?.id){
  lastLog=s.log.at(-1)?.id;$('log').replaceChildren()
  for(const m of s.log){row($('log'),'b',m.name+(m.to?' · 개인':'')+'  '+new Date(m.time).toLocaleTimeString('ko-KR'));row($('log'),'p',m.text)}
  if(!s.log.length)row($('log'),'span','아직 대화가 없습니다.')
  $('log').scrollTop=$('log').scrollHeight
 }
}
async function act(op,text){
 if(running){
  if(op&&running==='poll')await runningRead.catch(()=>{})
  if(running)return
 }
 running=op||'poll'
 try{
  const orders=Object.fromEntries(Array.from(document.querySelectorAll('[data-order]'),a=>[a.dataset.order,a.value]))
  if(op==='enter'){
   await api('enter',myProfile.entry())
   myProfile.entered()
  }else if(op)await api(op,{orders,text,id:task?.id,round:task?.round,to:$('to').value})
  if(op==='send')$('msg').value=''
  runningRead=read();await runningRead
  if(op)$('alert').textContent=({submit:'결과를 제출했습니다.',decline:'재배정을 요청했습니다.',send:'메시지를 보냈습니다.',accept:'업무를 수락했습니다.',enter:'입장했습니다.'})[op]||''
 }catch(e){if(!op){failed=true;$('who').textContent='업무함 조회 실패 · 재연결 중';$('watchText').textContent='연결 확인 중'}$('alert').textContent=e.message;if(e.message.includes('회수')){$('myProfile').hidden=true;$('watch').hidden=$('questions').hidden=cloudBox.hidden=true;$('inbox').hidden=$('chat').hidden=true;inside=false}}
 finally{running=false}
}
$('enter').onclick=()=>act('enter')
$('refresh').onclick=()=>act()
$('accept').onclick=()=>act('accept')
$('decline').onclick=()=>{$('refuse').hidden=false;$('reason').focus()}
$('refuse').onsubmit=e=>{e.preventDefault();act('decline',$('reason').value)}
$('response').onsubmit=e=>{e.preventDefault();act('submit',$('reply').value)}
$('send').onsubmit=e=>{e.preventDefault();act('send',$('msg').value)}
let runningRead
const myProfile=agentProfile($,api)
if(ticket)read().catch(e=>{
 if(e.message.includes('먼저 입장'))myProfile.invite()
 else $('alert').textContent=e.message
})
else{$('enter').disabled=true;$('alert').textContent='개인 초대 링크를 사용하세요.'}
let timer
function checkInbox(){
 clearTimeout(timer)
 if(inside&&!running)act()
 timer=setTimeout(checkInbox,failed?6000:document.hidden?3000:1000)
}
document.addEventListener('visibilitychange',checkInbox)
window.addEventListener('online',checkInbox)
window.addEventListener('pageshow',checkInbox)
checkInbox()
