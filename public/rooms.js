const conversations=(()=>{
 let active='',rooms=[],lastKey='',extra={},busy=false,generation=0,officeTitles=[]
 const labels=['수익 사무실','개발 사무실']
 const ownTitle=i=>officeTitles[i]||labels[i]
 const live=m=>['대기','작성 중','질문 중'].includes(m.status)
 const make=(id,title,ids=[],time=0)=>({id,title,ids:new Set(ids),time,lines:[],open:[],group:false})
 const cut=(s,n=30)=>String(s||'').replace(/\s+/g,' ').slice(0,n)
 const byId=id=>team.find(a=>a.id===id)?.name||'이전 직원'
 const routes=new Map(),targets=new Map()
 const clock=t=>t?new Date(t).toLocaleTimeString('ko-KR',{hour:'numeric',minute:'2-digit'}):''
 function collect(s,feed){
  const items=s.huddle?.messages||[],index=new Map(items.map(x=>[x.id,x])),list=new Map()
  const work=[s.development,...s.devHistory||[]].filter(Boolean)
  for(const m of items){
   let top=m
   for(let n=0;n<16;n++){
    const p=index.get(top.parent||top.fork||top.thread)
    if(!p)break
    top=p
   }
   const group=m.group||top.group,proj=m.project||top.project,dev=m.devTask||top.devTask
   const id=group?.id||proj||dev||top.id
   const name=group?.title||(proj?[s.pilot,...s.reports||[]].find(x=>x?.id===proj)?.title:dev?work.find(x=>x.id===dev)?.goal:top.body)
   if(!list.has(id))list.set(id,make(id,cut(name||top.body)||'업무 대화',group?.ids))
   const room=list.get(id)
   room.group=!!group;room.raw=true
   for(const v of [m.from,m.to])if(v&&v!=='me')room.ids.add(v)
   room.time=Math.max(room.time,m.answered||m.time)
   if(live(m))room.open.push(m)
   if(m.covered)room.lines.push({name:'셋톡',text:(m.handoff||'미접속')+' → '+m.recipient+' 재배정',at:m.time})
   if(!group||!m.turn)room.lines.push({name:m.by,text:m.body,to:group?'':m.recipient,at:m.time,ref:m})
   if(m.consulted&&!items.some(x=>x.parent===m.id&&x.reply))room.lines.push({name:'동료',text:m.consulted,at:m.answered||m.time})
   if(m.reply)room.lines.push({name:m.recipient,text:m.reply,at:m.answered||m.time,ref:m})
   if(m.issue||['실패','취소'].includes(m.status))room.lines.push({name:'셋톡',text:m.issue||m.status,at:m.answered||m.time})
  }
  for(const [k,j] of Object.entries({dialogue:feed.dialogue,project:feed.project})){
   if(!j)continue
   const ids=(j.members||j.pair).map(p=>p.id)
   const room=make(k+j.id,cut(j.goal),ids,j.at)
   room.kind=k;room.status=j.status
   room.lines=[{name:'대표',text:j.goal,at:j.at},...(j.messages||j.turns||[])]
   room.time=room.lines.at(-1)?.at||j.at||0
   if(['진행 중','실행 중'].includes(j.status))room.open.push({to:ids[(room.lines.length-1)%ids.length],status:j.status})
   list.set(room.id,room)
  }
  for(const j of feed.desk?.jobs||[]){
   for(const [i,t] of j.tasks.entries()){
    if(t.space!==Number(devMode)||(!t.call&&!t.history.length))continue
    const id='order-'+j.id+'-'+i
    const events=t.history,ids=[...new Set([...events.map(e=>e.id),t.call?.id].filter(Boolean))]
    const r=make(id,cut((t.final?'최종 통합 · ':'')+t.goal,32),ids,j.updated)
    r.kind='secretary';r.order=j.id;r.status=t.phase===5?'완료':j.status
    r.lines=[{name:'비서실',text:t.goal,at:j.at},...events.map(e=>({...e,name:e.name+' · '+e.stage}))]
    if(t.call&&!j.pause)r.open.push({to:t.call.id,status:t.call.stage})
    list.set(id,r)
   }
  }
  for(const room of list.values()){
   room.lines.sort((a,b)=>(a.at||0)-(b.at||0))
   room.place=room.ids.size>=3?'회의실':'라운지'
  }
  return [...list.values()].sort((a,b)=>Number(!!b.open.length)-Number(!!a.open.length)||b.time-a.time)
 }
 function route(){
  targets.clear()
  const taken={회의실:0,라운지:0}
  if(state.off)return
  for(const r of rooms){
   if(!r.open.length||r.ids.size<2)continue
   const order=[...new Set([...r.open.flatMap(m=>[m.to,m.from]),...r.ids])].filter(id=>id&&id!=='me'&&team.some(a=>a.id===id&&connected(a))&&!targets.has(id))
   if(order.length<2)continue
   const spot=r.place,cap=spot==='회의실'?6:4
   if(taken[spot]+2>cap)continue
   for(const id of order.slice(0,cap-taken[spot]))targets.set(id,{spot,slot:taken[spot]++,speaker:r.open[0].to===id,room:r.id})
  }
 }
 function move(id,x,z,rest,exit,now,paused,hall,width){
  const target=targets.get(id),key=target?target.spot+target.slot:''
  let v=routes.get(id)
  if(!v&&!target)return
  if(!v||v.key!==key){
   const sign=(target?.slot%2)?1:-1,meeting=target?.spot==='회의실'
   const tx=meeting?width/2-7+sign*1.64:sign*2.24
   const tz=meeting?dest.meeting+(Math.floor(target?.slot/2)-1)*1.46:hall+8.3+(target?.slot<2?-.91:.91)
   const start=[x,z]
   let points=rest?[[x,z],[exit,z]]:[start,[x,z-1.35],[exit,z-1.35]]
   if(z>hall){
    const lane=width*.305,via=Math.sign(exit||1)*(Math.abs(exit)>lane?lane+7:lane-7)
    points.push([exit,hall+13.25],[via,hall+13.25],[via,hall])
   }else points.push([exit,hall])
   if(target){
    points.push(...(meeting?[[width/2-1.15,hall],[width/2-1.15,hall-3.2],[tx,hall-3.2],[tx,tz]]:[[sign*3.9,hall],[sign*3.9,hall+5.2],[tx,hall+5.2],[tx,tz]]))
    if(v)points=[[v.x,v.z],...points.slice(-4)]
   }else points=[[v.x,v.z],...v.points.slice(0,(v.segment??0)+1).reverse(),start]
   const distances=points.slice(1).map(([u,w],i)=>Math.hypot(u-points[i][0],w-points[i][1]))
   const length=distances.reduce((s,t)=>s+t,0)
   v={key,points,distances,length,x:points[0][0],z:points[0][1],start:now,duration:Math.max(1100,length*98),angle:target?-sign*Math.PI/2:rest}
   routes.set(id,v)
  }
  const t=paused?(v.progress??1):Math.min(1,(now-v.start)/v.duration)
  v.progress=t
  let d=v.length*t*t*(3-2*t),angle=v.angle
  for(let i=0;i<v.distances.length;i++){
   const [sx,sz]=v.points[i],[ex,ez]=v.points[i+1],h=v.distances[i]
   if(d<=h||i===v.distances.length-1){
    const f=h?Math.min(1,d/h):1
    v.segment=i;v.x=sx+(ex-sx)*f;v.z=sz+(ez-sz)*f
    if(t<.96)angle=Math.atan2(ex-sx,ez-sz)
    break
   }
   d-=h
  }
  if(!target&&t>=1){routes.delete(id);return}
  return {x:v.x,z:v.z,angle,walking:t<1,voice:target?.speaker&&t>=1&&!paused,seat:target?.spot==='라운지'?.3:0}
 }
 const dest={}
 function enter(id){
  const index=k=>rooms.findIndex(r=>r.id===k)
  const direction=index(id)>=index(active)?1:-1
  active=id;lastKey=''
  if(!$('workPanel').hidden||dm||document.body.classList.contains('wide')||(!document.body.classList.contains('chatting')&&innerWidth<=820)){
   const draft=dm?'':$('msg').value
   openChat();active=id
   if(draft)$('msg').value=draft
  }
  paint()
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   const panel=$(id==='secretary'?'deskPane':id?'roomThread':'log')
   panel?.animate?.([{opacity:.46,translate:direction*16+'px 0'},{opacity:1,translate:'0 0'}],{duration:290,easing:'cubic-bezier(.2,.82,.25,1)'})
  }
 }
 function newRoom(){
  show('새 대화방','<form id="groupForm"><label>방 이름<input maxlength="36" required id="groupTitle" placeholder="예) 다음 주 기획 회의"></label><div id="groupPeople"></div><label>첫 메시지<textarea required maxlength="1400" id="groupGoal" rows="3"></textarea></label><small id="groupCost"></small><button class="primary full" id="groupStart">대화 시작</button></form>')
  const choices=team.filter(a=>a.kind==='guest')
  const ids=[]
  const update=()=>{
   $('groupStart').disabled=ids.length<2||ids.length>4
   $('groupCost').textContent=ids.length<2?'직원 2~4명 선택 · 첫 직원이 진행':byId(ids[0])+' 진행 · '+(ids.length<3?'라운지':'회의실')+' · 응답 '+(ids.length+1)+'회 예정'
  }
  for(const a of choices){
   const b=put($('groupPeople'),'button',a.name+' · '+(connected(a)?'접속':'대기'),'roomChoice')
   b.type='button';b.setAttribute('aria-pressed','false')
   b.onclick=()=>{
    if(ids.includes(a.id))ids.splice(ids.indexOf(a.id),1)
    else if(ids.length<4)ids.push(a.id)
    b.setAttribute('aria-pressed',String(ids.includes(a.id)));update()
   }
  }
  if(choices.length<2)put($('groupPeople'),'button','직원 연결','option').onclick=e=>{e.preventDefault();hireStaff()}
  update()
  $('groupForm').onsubmit=async e=>{
   e.preventDefault()
   const btn=$('groupStart');btn.disabled=true
   try{
    const r=await api('room-group',{title:$('groupTitle').value,ids,text:$('groupGoal').value})
    modal.close();await refresh();enter(r.room)
   }catch(e){err(e)}finally{btn.disabled=false}
  }
 }
 function listRooms(spot=''){
  show(spot||'팀 채팅','<div id="roomList"></div>')
  const root=$('roomList')
  put(root,'button','＋ 새 대화방','primary full').onclick=newRoom
  put(root,'button','한 명에게 질문','option').onclick=()=>ask()
  for(const r of rooms.filter(r=>!spot||r.place===spot)){
   const b=put(root,'button','','roomRow')
   put(b,'strong',(r.open.length?'● ':'')+r.title)
   put(b,'small',r.place+' · '+r.ids.size+'명 · '+clock(r.time))
   put(b,'span',cut(r.lines.at(-1)?.text,48))
   b.onclick=()=>{modal.close();enter(r.id)}
  }
  if(!root.querySelector('.roomRow'))put(root,'p','아직 대화가 없어요.')
 }
 function init(){
  $('log').insertAdjacentHTML('beforebegin','<div id="roomWarning" role="status" style="font-size:12px;overflow-wrap:anywhere" hidden></div><div role="navigation" id="roomBar" aria-label="팀 대화방"></div><div id="roomThread" hidden><div id="roomMeta"></div><div id="roomLines" aria-live="polite"></div><div id="roomSend"></div></div>')
  const outside=e=>{const r=modal.getBoundingClientRect();return e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)}
  let began=false
  modal.addEventListener('pointerdown',e=>{began=outside(e)})
  modal.addEventListener('click',e=>{if(began&&outside(e))$('close')?.click();began=false})
  document.addEventListener('pointerdown',e=>{
   const tools=$('toolsFold')
   if(tools?.open&&!tools.contains(e.target))tools.open=false
  })
  if(isDesktopPC){
   let delay=2500
   const notice=text=>{
    const el=$('roomWarning')
    if(el){el.textContent=text;el.hidden=!text}
   }
   const tick=async()=>{
    if(state&&!document.hidden&&!busy){
     busy=true
     const before=generation
     try{
      const next=await localAction('room-feed',{rev:extra.rev})
      if(before===generation){
       if(!next.unchanged){
        extra=next;officeTitles=extra.titles||[];officePicker();paint()
       }
       notice(extra.warnings?.join(' · ')||'')
      }
      delay=2500
     }catch{
      extra.rev='';delay=Math.min(20000,delay*2)
      notice('대화방 연결을 다시 시도하고 있어요.')
     }finally{busy=false}
    }
    setTimeout(tick,delay)
   }
   setTimeout(tick,800)
  }
 }
 function paint(){
  if(!state||!$('roomBar'))return
  rooms=collect(state,extra);route()
  const bar=$('roomBar'),thread=$('roomThread')
  bar.hidden=!!dm
  const desk=active==='secretary'&&!dm
  const room=!dm&&rooms.find(r=>r.id===active)
  if(!room&&!desk)active=''
  if(typeof secretaryUI!=='undefined')secretaryUI.paint(desk,extra.desk)
  thread.hidden=!room
  document.querySelector('aside').classList.toggle('inRoom',!!room||desk)
  if(dm){lastKey='';return}
  const key=JSON.stringify([active,extra.desk?.jobs.map(j=>j.status),rooms.map(r=>[r.id,r.title,r.lines.length,r.time,r.status,r.open.map(m=>m.status),r.lines.at(-1)?.text?.slice(-50)])])
  if(key===lastKey)return
  lastKey=key
  const offset=bar.querySelector('.roomTabs')?.scrollLeft||0
  bar.replaceChildren()
  const tabs=put(bar,'div','','roomTabs')
  const tab=(id,title,on)=>{const b=put(tabs,'button',title);b.classList.toggle('selected',id===active);b.onclick=on;return b}
  if(typeof secretaryUI!=='undefined'){
   const pin=tab('secretary','비서실',()=>enter('secretary'));bar.prepend(pin)
   pin.classList.toggle('needsAction',!!extra.desk?.jobs.some(j=>['확인 필요','결과 확인'].includes(j.status)))
  }
  tab('','전체',()=>enter(''))
  for(const r of rooms){
   const b=tab(r.id,(r.open.length?'● ':'')+cut(r.title,14),()=>enter(r.id));b.title=r.title
  }
  if(typeof secretaryUI!=='undefined'){
   const select=put(bar,'select','','roomCompact')
   select.setAttribute('aria-label','팀 채팅방 선택')
   select.add(new Option('전체 채팅',''))
   for(const r of rooms)select.add(new Option((r.open.length?'● ':'')+r.title,r.id))
   select.value=room?.id||''
   if(desk){
    select.options[0].text='전체 채팅으로'
    const label=new Option('채팅방 선택','-');label.disabled=true;select.add(label);select.value='-'
   }else select.classList.add('selected')
   select.onchange=()=>enter(select.value)
  }
  tabs.scrollLeft=offset
  tabs.addEventListener('wheel',e=>{if(!e.deltaX&&e.deltaY&&!e.ctrlKey&&tabs.scrollWidth>tabs.clientWidth){tabs.scrollLeft+=e.deltaY;e.preventDefault()}},{passive:false})
  const list=put(bar,'button','목록');list.onclick=()=>listRooms()
  const plus=put(bar,'button','＋');plus.title='새 대화방';plus.onclick=newRoom
  if(!room){thread.dataset.room='';return}
  const meta=$('roomMeta'),lines=$('roomLines'),send=$('roomSend')
  const changed=thread.dataset.room!==room.id
  thread.dataset.room=room.id
  if(changed){const b=tabs.querySelector('.selected');tabs.scrollLeft=Math.max(0,b.offsetLeft-tabs.offsetLeft-20)}
  meta.replaceChildren()
  put(meta,'strong',room.title)
  put(meta,'small',room.place+' · '+[...room.ids].map(byId).join(', ')+' · '+(room.status||room.open[0]?.status||'종료'))
  const bottom=changed||lines.scrollHeight-lines.scrollTop-lines.clientHeight<80
  const before=lines.scrollTop
  const expanded=new Set([...lines.querySelectorAll('details[open]')].map(e=>e.dataset.seq))
  const prior=changed?Infinity:lines.querySelectorAll('.bubbleRow').length
  lines.replaceChildren()
  for(const [i,m] of room.lines.entries()){
   const row=put(lines,'div','','bubbleRow'+(m.name==='대표'?' self':''))
   if(i>=prior)row.classList.add('newBubble')
   const label=put(row,'small',m.name+(m.to?' → '+m.to:'')+'  '+clock(m.at))
   if(m.model)label.title=m.model
   const text=String(m.text||'')
   if(text.length>240){
    const d=put(row,'details','');d.dataset.seq=i
    put(d,'summary',cut(text,90)+'… 더보기');put(d,'p',text);d.open=!changed&&expanded.has(String(i))
   }else put(row,'p',text)
   if(m.ref&&!room.group&&m.ref.reply&&m.name===m.ref.recipient)put(row,'button','이어 묻기').onclick=()=>ask(m.ref)
  }
  if(room.open.length)put(lines,'small',(byId(room.open[0].to))+' · '+room.open[0].status,'waitingRoom')
  lines.scrollTop=bottom?lines.scrollHeight:before
  send.replaceChildren()
  if(room.kind==='secretary')put(send,'button','비서실에서 보기','option').onclick=()=>{secretaryUI.select(room.order);enter('secretary')}
  else if(room.kind)put(send,'button',room.kind==='project'?'수정안 확인':'모델 협업 열기','option').onclick=()=>room.kind==='project'?openProjectDesk():openModelDialogue()
  else if(room.group&&!room.open.length)put(send,'button','새 메시지 보내기','option').onclick=()=>ask(null,room)
  else if(room.open.some(m=>!m.project&&!m.parent&&!m.devTask&&!m.fork)){
   const m=room.open.find(m=>!m.project&&!m.parent&&!m.devTask&&!m.fork)
   put(send,'button','요청 취소','option').onclick=async()=>{try{await api('room-stop',{id:m.id});await refresh()}catch(e){err(e)}}
  }else if(room.raw)put(send,'button','담당자에게 질문','option').onclick=()=>ask(room.lines.findLast(l=>l.ref)?.ref)
 }
 function ask(ref,group){
  show(group?.title?esc(group.title):'직원에게 질문','<form id="roomPost"><div id="roomTarget"></div><textarea required rows="3" maxlength="1400" id="roomText"></textarea><button class="primary full">보내기</button></form>')
  let to
  if(!group){
   to=put($('roomTarget'),'select','')
   for(const a of team.filter(a=>a.kind==='guest'))to.add(new Option(a.name,a.id))
   if(ref)to.value=ref.to
  }else put($('roomTarget'),'small','참여 직원에게 공유 · 응답 '+(group.ids.size+1)+'회 예정')
  $('roomPost').onsubmit=async e=>{
   e.preventDefault()
   const text=$('roomText').value,btn=e.target.querySelector('button');btn.disabled=true
   try{
    const v=group?await api('room-group',{room:group.id,text}):await api('room-ask',{to:to.value,thread:ref?.id,text})
    modal.close();await refresh()
    if(!group)enter(rooms.find(r=>r.open.some(m=>m.id===v.id))?.id||'')
   }catch(e){err(e)}finally{btn.disabled=false}
  }
 }
 return {init,paint,enter,updateDesk(data){generation++;extra.rev="";extra.desk=data;paint()},async seeDialogue(){try{const seq=++generation,next=await localAction('room-feed');if(seq!==generation)return;if(!next.dialogue)throw Error('대화 기록을 확인하세요.');generation++;extra=next;modal.close();enter('dialogue'+extra.dialogue.id)}catch(e){err(e)}},collect,move,dest,ownTitle,listRooms,ask,newRoom,reset(){active='';lastKey=''},motion:()=>targets.size||routes.size,clear:()=>routes.clear()}
})()
