function chatDate(at,day=false){
 if(!at)return ''
 const d=new Date(Number(at)+32400000)
 if(!Number.isFinite(+d))return ''
 const iso=d.toISOString()
 return iso.slice(0,10).replaceAll('-','.')+(day?' ('+'일월화수목금토'[d.getUTCDay()]+')':'')+' '+iso.slice(11,16)
}
const chatDocs=(()=>{
 const attachments=new WeakMap()
 const format=/\n?\[파일: ([^\n\r/\\[\]]{1,80}\.(?:txt|md|csv|json))\]\r?\n([\s\S]*?)\r?\n\[\/파일\]/gi
 const plain=s=>s.replace(/^\s*#{1,6}\s+/gm,'').replace(/\*\*([^*\n]+)\*\*/g,'$1').replace(/^\/(질문|위임|지원|보류)\s+/gm,'$1 · ')
 const part=s=>plain(s).split('\n').filter(x=>x.trim()).join('\n')
 function preview(s){return part(String(s||'').replace(format,'\n📎 $1')).slice(0,90)}
 function view(name,body){
  show('파일 미리보기','<div id="filePreview"></div>')
  const box=$('filePreview')
  put(box,'strong',name)
  put(box,'pre',body)
  const b=put(box,'button','텍스트로 저장','option')
  b.onclick=()=>{
   const link=document.createElement('a')
   link.download=name.replace(/[^가-힣a-z0-9_. -]/gi,'_').replace(/[.]txt$/i,'')+'.txt'
   link.href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}))
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
 }
 function rich(target,source){
  // Build DOM exclusively from text nodes. Never interpret HTML from workers.
  const blocks=source.split(/^ *\x60\x60\x60[^\n]*$/gm)
  blocks.forEach((block,i)=>{
   if(i%2){put(put(target,'pre','','taskCode'),'code',block.replace(/^\n/,'').trimEnd());return}
   const p=put(target,'p','')
   for(const line of block.split('\n')){
    if(!line.trim())continue
    const row=put(p,'span','')
    if(/^#{1,6} /.test(line))put(row,'strong',line.replace(/^#+ /,''))
    else for(const [n,piece] of line.split(/(\*\*[^*\n]+\*\*|\x60[^\x60\n]+\x60)/).entries()){
     if(n%2)put(row,piece.startsWith('*')?'strong':'code',piece.startsWith('*')?piece.slice(2,-2):piece.slice(1,-1))
     else row.append(document.createTextNode(piece))
    }
    p.append(document.createElement('br'))
   }
  })
 }
 function render(parent,raw,seq,open){
  const docs=[]
  const body=String(raw).replace(format,(_,name,data)=>{docs.push([name,data]);return ''})
  const text=part(body)
  if(text){
   const first=text.split(/\n|(?<=[.!?。])\s/)[0].slice(0,125)
   if(text.length>1400||text.split('\n').length>22){
    const d=put(parent,'details','','chatLong');d.dataset.seq=String(seq)
    put(d,'summary',first+' … 더보기')
    rich(d,body);d.open=!!open
   }else rich(parent,body)
  }
  for(const [name,data] of docs)put(parent,'button','📎 '+name,'docOpen').onclick=()=>view(name,data)
  if(body!==plain(body)&&!docs.length){
   const d=put(parent,'details','','chatOriginal')
   put(d,'summary','원문');put(d,'pre',body)
  }
 }
 function bind(area,host,limit){
  const pick=put(host,'button','','clipButton')
  pick.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 11.5 11 20.4a6 6 0 0 1-8.5-8.5L12.4 2a4.2 4.2 0 0 1 6 6L8.6 17.8a2.4 2.4 0 0 1-3.4-3.4L14 5.6"/></svg>'
  pick.type='button';pick.title='텍스트 파일 첨부';pick.setAttribute('aria-label',pick.title)
  if(area.id==='msg')$('toolsFold').after(pick)
  else host.prepend(pick)
  const tray=document.createElement('div');tray.className='docTray';tray.hidden=true;area.before(tray)
  const file=document.createElement('input');file.type='file';file.accept='.txt,.md,.csv,.json';file.hidden=true;tray.append(file)
  const label=put(tray,'button','');label.type='button'
  const remove=put(tray,'button','×');remove.type='button';remove.setAttribute('aria-label','첨부 취소')
  pick.onclick=()=>file.click()
  remove.onclick=()=>clear(area)
  file.onchange=async()=>{
   const f=file.files[0];file.value=''
   if(!f)return
   const target=typeof dm==='string'?dm:''
   try{
    if(!/\.(txt|md|csv|json)$/i.test(f.name)||f.size>limit*4)throw Error('UTF-8 TXT·MD·CSV·JSON 파일을 선택하세요. 메시지 포함 최대 '+limit+'자예요.')
    const data=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()).replace(/\r\n?/g,'\n')
    if(!area.isConnected||target!==dm)return
    if(!data.trim()||data.includes('\0')||/\[\/?파일[:\]]/i.test(data))throw Error('빈 파일, 바이너리, 중첩된 첨부는 보낼 수 없어요.')
    const name=f.name.replace(/[^가-힣a-z0-9_. -]/gi,'_').slice(-72)
    const block='\n[파일: '+name+']\n'+data+'\n[/파일]'
    if(block.length+area.value.length>limit)throw Error('메시지와 첨부를 합쳐 '+limit+'자까지 보낼 수 있어요.')
    if(!await inlineCheck(name+' 내용을 채팅에 포함합니다. 참여자와 연결된 AI에 공유되고 대화 기록에 남아요. 첨부할까요?'))return
    label.textContent='📎 '+name;label.onclick=()=>view(name,data)
    tray.hidden=false;attachments.set(area,{tray,block,limit,label});area.required=false;area.focus()
   }catch(e){err(e)}
  }
 }
 function clear(area){
  const a=attachments.get(area)
  if(a){a.tray.hidden=true;a.label.onclick=null;area.required=true;attachments.delete(area)}
 }
 function read(area){
  const a=attachments.get(area),raw=area.value.trim()
  if(!a)return raw
  const text=(raw||'첨부 자료를 확인해 주세요.')+a.block
  if(text.length>a.limit)throw Error('첨부 포함 '+a.limit+'자 이내로 줄여 주세요.')
  return text
 }
 const drafts=new Map()
 function switchDraft(area,from,to){
  if(from===to)return
  const a=attachments.get(area)
  if(area.value||a)drafts.set(from,{text:area.value,a,title:a?.label.textContent,open:a?.label.onclick})
  else drafts.delete(from)
  clear(area)
  const draft=drafts.get(to)
  drafts.delete(to)
  area.value=draft?.text||''
  if(draft?.a){
   const {a,title,open}=draft
   a.label.textContent=title;a.label.onclick=open;a.tray.hidden=false
   attachments.set(area,a);area.required=false
  }
 }
 function sent(area,to,raw,attachment){
  if(dm===to){
   if(area.value.trim()===raw&&attachments.get(area)===attachment){area.value='';clear(area)}
  }else{
   const draft=drafts.get(to)
   if(draft?.text.trim()===raw&&draft.a===attachment)drafts.delete(to)
  }
 }
 return {rich,bind,read,clear,render,preview,switchDraft,sent,attachment:area=>attachments.get(area)}
})()
const conversations=(()=>{
 let pinKey='',pins=[]
 function loadPins(){
  const key='settalk.pins.'+Number(devMode)+'.'+state.officeCode
  if(key===pinKey)return
  pinKey=key;pins=[]
  try{const items=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(items))pins=items.filter(x=>typeof x==='string')}catch{}
 }
 function pinControl(inbox){
  const b=$('pinRoom')
  b.hidden=inbox||!!dm
  if(b.hidden)return
  const id=active,selected=pins.includes(id)
  b.setAttribute('aria-pressed',String(selected))
  b.title=selected?'고정 해제':'채팅방 고정'
  b.setAttribute('aria-label',b.title)
  if(!b.innerHTML)b.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 3h10l-1.5 7 3.5 4v1H5v-1l3.5-4Z"/><path d="M12 15v7"/></svg>'
  b.onclick=()=>{
   const next=selected?pins.filter(x=>x!==id):[id,...pins]
   try{localStorage.setItem(pinKey,JSON.stringify(next))}catch{return err(Error('고정 상태를 저장할 수 없어요.'))}
   pins=next;lastKey='';paint()
  }
 }
 let staffView=false
 let active='inbox',rooms=[],lastKey='',extra={},busy=false,generation=0,officeTitles=[]
 const drafts=new Map()
 const labels=['수익 사무실','개발 사무실']
 const ownTitle=i=>officeTitles[i]||labels[i]
 const live=m=>['대기','작성 중','질문 중'].includes(m.status)
 const make=(id,title,ids=[],time=0)=>({id,title,ids:new Set(ids),time,lines:[],open:[],group:false})
 const cut=(s,n=30)=>String(s||'').replace(/\s+/g,' ').slice(0,n)
 const byId=id=>team.find(a=>a.id===id)?.name||'이전 직원'
 const routes=new Map(),targets=new Map()
 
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
   const archived=proj?s.reports?.find(x=>x.id===proj):null
   const name=group?.title||(proj?(archived||(s.pilot?.id===proj?s.pilot:null))?.title:dev?work.find(x=>x.id===dev)?.goal:top.body)
   if(!list.has(id))list.set(id,make(id,cut(name||top.body)||'업무 대화',group?.ids))
   const room=list.get(id)
   if(archived){room.status=archived.posted?'게시 완료':'취소됨';if(room.title==='소재 조사 중')room.title='콘텐츠 프로젝트'}
   room.group=!!group;room.raw=true
   if(group){
    room.purpose=group.place
    if(!m.turn&&(!room.round||m.time>=room.round.time))room.round={id:m.roundId,time:m.time,topic:m.topic||m.body}
    if(m.turn===group.ids.length&&m.reply&&room.round?.id===m.roundId)room.round.conclusion=m.reply
   }
   for(const v of [m.from,m.to])if(v&&v!=='me')room.ids.add(v)
   room.time=Math.max(room.time,m.answered||m.time)
   if(live(m))room.open.push(m)
   if(m.covered)room.lines.push({name:'셋톡',text:(m.handoff||'미접속')+' → '+m.recipient+' 재배정',at:m.time})
   if(!group||!m.turn)room.lines.push({name:m.by,text:m.body,to:group?'':m.recipient,at:m.time,ref:m})
   if(m.consulted&&!items.some(x=>x.parent===m.id&&x.reply))room.lines.push({name:'동료',text:m.consulted,at:m.answered||m.time})
   if(m.reply)room.lines.push({name:m.recipient,text:m.reply,at:m.answered||m.time,ref:m})
   if((!archived||m.status!=='취소')&&(m.issue||['실패','취소'].includes(m.status)))room.lines.push({name:'셋톡',text:m.issue||m.status,at:m.answered||m.time})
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
    if(t.space!==Number(devMode)||(!j.source&&!t.call&&!t.history.length))continue
    const id='order-'+j.id
    const events=t.history,ids=[...new Set([...events.map(e=>e.id),t.call?.id].filter(Boolean))]
    const r=list.get(id)||make(id,cut(j.goal||t.goal,32),ids,j.updated)
    for(const v of ids)r.ids.add(v)
    r.kind='secretary';r.order=j.id;r.card=j.card?.id;r.status=j.status
    r.lines.push({name:'비서실',text:t.goal,at:j.at},...events.map(e=>({...e,name:e.name+' · '+e.stage})))
    if(t.call&&!j.pause)r.open.push({to:t.call.id,status:t.call.stage})
    list.set(id,r)
   }
  }
  for(const room of list.values()){
   room.lines.sort((a,b)=>(a.at||0)-(b.at||0))
   room.place=room.purpose||(room.ids.size>=3?'회의실':'라운지')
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
   const spot=r.place,cap=spot==='회의실'?12:4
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
   const tx=meeting?dest.east+sign*1.97:dest.loungeX+sign*2.24
   const tz=meeting?dest.meeting+(Math.floor(target?.slot/2)-2.5)*1.76:dest.loungeZ+(target?.slot<2?-.91:.91)
   const start=[x,z]
   let points=rest?[[x,z],[exit,z]]:[start,[x,z-1.35],[exit,z-1.35]]
   points.push([exit,hall])
   if(target){
    points.push(...(meeting?[[width/2-1.15,hall],[width/2-1.15,hall-3.2],[tx,hall-3.2],[tx,tz]]:[[tx,hall],[tx,dest.loungeZ+4],[tx,tz]]))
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
 const searches=['','']
 function enter(id){
  window.leaveLive?.()
  const index=k=>rooms.findIndex(r=>r.id===k)
  const direction=index(id)>=index(active)?1:-1
  active=id;lastKey=''
  if(!$('workPanel').hidden||dm||document.body.classList.contains('wide')||(!document.body.classList.contains('chatting')&&innerWidth<=820)){
   const draft=dm?'':$('msg').value
   openChat();active=id
   if(draft)$('msg').value=draft
  }
  paint()
  if(officeMotion.enabled()){
   const panel=$(id==='inbox'?'roomBar':id==='secretary'?'deskPane':id?'roomThread':'log')
   officeMotion.enter(panel,direction*24,0)
   if(id==='inbox')officeMotion.cascade(panel,'.talkItem')
  }
 }
 async function checkTransfer(ids,text){
  const recipients=[...ids].map(id=>team.find(a=>a.id===id))
  if(recipients.some(a=>!a))throw Error('참여자를 다시 확인하세요.')
  const file=text.match(/\[파일: ([^\n]+)\]/)?.[1]
  if(!file&&recipients.every(a=>isPCStaff(a.provider)))return true
  return await inlineCheck('받는 직원 · '+recipients.map(a=>a.name+' ('+a.provider+')').join(', ')+'\n전달 자료 · '+(file||'메시지만')+'\n'+text.slice(0,240)+(text.length>240?'…':'')+'\n대화 기록에 남습니다. 전송할까요?')
 }
 function newRoom(spot=''){
  show('새 대화방','<form id="groupForm"><label>대화 목적<select id="groupPlace"><option>회의실</option><option>라운지</option></select></label><label>방 이름<input maxlength="36" required id="groupTitle" placeholder="예) 다음 주 기획 회의"></label><div id="groupPeople"></div><label><span id="groupPurpose"></span><textarea required maxlength="1400" id="groupGoal" rows="3"></textarea></label><small id="groupCost"></small><button class="primary full" id="groupStart">대화 시작</button></form>')
  const place=$('groupPlace')
  place.value=spot==='라운지'?'라운지':'회의실'
  const choices=team.filter(a=>a.kind==='guest')
  const ids=[]
  const update=()=>{
   const meeting=place.value==='회의실',max=meeting?12:4
   $('groupPurpose').textContent=meeting?'안건 · 함께 결정할 내용':'대화 주제 · 자유롭게 나눌 의견'
   $('groupStart').disabled=ids.length<2||ids.length>max
   $('groupCost').textContent=ids.length<2||ids.length>max?'직원 2~'+max+'명 선택 · 첫 직원이 진행':ids.map(byId).join(', ')+' · '+place.value+' · 응답 '+(ids.length+1)+'회 예정'
  }
  place.onchange=update
  for(const a of choices){
   const b=put($('groupPeople'),'button',a.name+' · '+(connected(a)?'접속':'대기'),'roomChoice')
   b.type='button';b.setAttribute('aria-pressed','false')
   b.onclick=()=>{
    if(ids.includes(a.id))ids.splice(ids.indexOf(a.id),1)
    else if(ids.length<(place.value==='회의실'?12:4))ids.push(a.id)
    b.setAttribute('aria-pressed',String(ids.includes(a.id)));update()
   }
  }
  if(choices.length<2)put($('groupPeople'),'button','직원 연결','option').onclick=e=>{e.preventDefault();hireStaff()}
  update()
  chatDocs.bind($('groupGoal'),$('groupForm'),7400)
  $('groupForm').onsubmit=async e=>{
   e.preventDefault()
   const btn=$('groupStart');btn.disabled=true
   try{
    const text=chatDocs.read($('groupGoal'))
    if(!await checkTransfer(ids,text))return
    const r=await api('room-group',{title:$('groupTitle').value,ids,text,place:place.value})
    modal.close();await refresh();enter(r.room)
   }catch(e){err(e)}finally{btn.disabled=false}
  }
 }
 function listRooms(spot=''){
  show(spot||'팀 채팅','<div id="roomList"></div>')
  const root=$('roomList')
  if(spot)put(root,'p',spot==='회의실'?'안건을 논의하고 진행자가 결론과 남은 쟁점을 정리합니다.':'질문과 아이디어를 자유롭게 나눕니다. 결재나 업무 배정은 진행하지 않습니다.')
  put(root,'button',spot==='회의실'?'＋ 회의 시작':spot?'＋ 라운지 대화':'＋ 새 대화방','primary full').onclick=()=>newRoom(spot)
  put(root,'button','한 명에게 질문','option').onclick=()=>ask()
  for(const r of rooms.filter(r=>!spot||r.place===spot)){
   const b=put(root,'button','','roomRow')
   put(b,'strong',(r.open.length?'● ':'')+r.title)
   put(b,'small',r.place+' · '+r.ids.size+'명 · '+chatDate(r.time))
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
  if(canManage){
   let delay=2500,tickTimer,again=false
   const notice=text=>{
    const el=$('roomWarning')
    if(el){el.textContent=text;el.hidden=!text}
   }
   const tick=async()=>{
    clearTimeout(tickTimer)
    if(busy){again=true;return}
    if(state&&!document.hidden&&!busy){
     busy=true
     const before=generation
     try{
      const next=await localAction('room-feed',{rev:extra.rev})
      if(before===generation){
       if(!next.unchanged){
        extra=next;companionNotices(next).catch(()=>{});extraOffices=extra.offices||[];officeTitles=extra.titles||[];officePicker();paint();updateApproval();if($('reports'))fillReports()
       }
       notice(extra.warnings?.join(' · ')||'')
      }
      delay=2500
     }catch{
      extra.rev='';delay=Math.min(20000,delay*2)
      notice('대화방 연결을 다시 시도하고 있어요.')
     }finally{busy=false}
    }
    tickTimer=setTimeout(tick,again?180:officeOnline&&extra.rev&&delay===2500?15000:delay);again=false
   }
   tickTimer=setTimeout(tick,800)
   window.addEventListener('office-change',tick)
  }
 }
 function paint(){
  if(!state||!$('roomBar'))return
  rooms=collect(state,extra);route()
  const bar=$('roomBar'),thread=$('roomThread')
  bar.hidden=!!dm
  const desk=active==='secretary'&&!dm
  const room=!dm&&rooms.find(r=>r.id===active)
  if(active&&!room&&!desk&&active!=='inbox')active='inbox'
  if(typeof secretaryUI!=='undefined')secretaryUI.paint(desk,extra.desk)
  thread.hidden=!room
  if(active==='inbox')thread.dataset.room=''
  const inbox=active==='inbox'&&!dm
  const side=document.querySelector('aside')
  side.classList.toggle('inRoom',!!room||desk||inbox)
  bar.hidden=!inbox
  const back=$('back')
  loadPins();pinControl(inbox)
  back.hidden=inbox
  back.title=staffView?'직원 목록':'채팅방 목록'
  back.onclick=()=>enter('inbox')
  if($('rollCall')){
   $('rollCall').hidden=!!(dm||room||desk||inbox)
   if($('rollCall').hidden)$('rollResult').hidden=true
  }
  $('channel').textContent=inbox?'채팅':room?'대화방':desk?'비서실':dm?byId(dm):'전체 채팅'
  window.syncNavigation?.()
  if(dm){lastKey='';return}
  const key=JSON.stringify([active,staffView,[...unread],state.log?.at(-1)?.id,team.map(a=>[a.id,a.name,a.kind,a.pic,a.photoRevision,staffView?staffPresence(a):'']),extra.desk?.jobs.map(j=>[j.status,j.rev]),rooms.map(r=>[r.id,r.title,r.lines.length,r.time,r.status,r.open.map(m=>m.status),r.lines.at(-1)?.text?.slice(-50)])])
  if(key===lastKey)return
  lastKey=key
  if(inbox){
   const y=bar.scrollTop,focused=document.activeElement?.id==='roomSearch'
   const caret=focused?document.activeElement.selectionStart:0
   bar.replaceChildren()
   const switcher=put(bar,'div','','inboxSwitch')
   for(const [staff,title] of [[false,'전체'],[true,'1:1'],['meet','회의/라운지']]){
    const b=put(switcher,'button',title)
    b.setAttribute('aria-pressed',String(staffView===staff))
    if(staff===true&&unread.size)b.classList.add('hasUnread')
    b.onclick=()=>{if(staff===staffView)return;staffView=staff;bar.scrollTop=0;paint();officeMotion.cascade(bar,'.talkItem')}
   }
   if(staffView==='meet'){
    for(const name of ['회의실','라운지'])put(bar,'button',name,'talkItem').onclick=()=>listRooms(name)
    return
   }
   const search=put(bar,'input','','roomSearch');search.type='search';search.id='roomSearch'
   search.placeholder=staffView?'직원 이름 검색':'채팅방 이름 검색'
   search.setAttribute('aria-label',search.placeholder);search.value=searches[Number(staffView)]
   function setupSearch(){
    const empty=put(bar,'p','검색 결과가 없어요.','searchEmpty')
    const list=Array.from(bar.querySelectorAll('.talkItem'))
    function filter(){
     const key=search.value.trim().toLocaleLowerCase()
     searches[Number(staffView)]=search.value
     for(const row of list)row.hidden=!row.querySelector('strong').textContent.toLocaleLowerCase().includes(key)
     empty.hidden=!key||list.some(row=>!row.hidden)
    }
    search.oninput=filter
    search.onkeydown=e=>{
     if(e.isComposing)return
     if(e.key==='Enter')list.find(row=>!row.hidden)?.click()
     if(e.key==='Escape'){search.value='';filter()}
    }
    filter()
    if(focused){search.focus({preventScroll:true});search.setSelectionRange(caret,caret)}
    bar.scrollTop=y
   }
   const row=(title,last,on,mark,attention=false)=>{
    const b=put(bar,'button','','talkItem')
    if(typeof mark==='object'){
     const image=put(b,'img','','talkFace')
     image.src=staffImage(mark);image.alt=''
    }else put(b,'span',mark,'talkFace')
    put(b,'strong',title)
    const stamp=put(b,'small',chatDate(last?.at||last?.time))
    if(typeof mark==='object'){
     stamp.textContent=presenceName(mark)
     stamp.dataset.presence=staffPresence(mark)
     stamp.title=chatDate(last?.at||last?.time)
    }
    put(b,'span',chatDocs.preview(last?.text)||'대화 시작','snippet')
    b.classList.toggle('pendingTalk',attention);b.onclick=on
   }
   const log=state.log||[]
   if(staffView){
    const people=team.filter(a=>a.kind==='guest')
    const recent=people.map(a=>({a,last:log.findLast(m=>m.to&&(m.to===a.id||m.from===a.id))}))
    recent.sort((a,b)=>(b.last?.time||0)-(a.last?.time||0)||a.a.name.localeCompare(b.a.name,'ko'))
    for(const {a,last} of recent)row(a.name,last,()=>openChat(a.id),a,unread.has(a.id))
    if(!people.length)put(bar,'p','개인 대화가 가능한 직원이 없어요.','empty')
    setupSearch()
    return
   }
   put(bar,'button','＋ 새 채팅방','newChat').onclick=newRoom
   const items=[{id:'',title:'전체 채팅',last:log.findLast(m=>!m.to),mark:'전체'}]
   if(typeof secretaryUI!=='undefined'){
    const j=extra.desk?.jobs[0]
    items.push({id:'secretary',title:'비서실',last:{at:j?.updated,text:j?.goal||'업무 지시'},mark:'비서',alert:extra.desk?.jobs.some(j=>['확인 필요','결과 확인'].includes(j.status))})
   }
   for(const r of [...rooms].sort((a,b)=>b.time-a.time))items.push({id:r.id,title:r.title,last:r.lines.at(-1),mark:r.group?'그룹':'업무',alert:r.open.length>0})
   const rank=id=>pins.includes(id)?pins.indexOf(id):pins.length
   for(const r of items.sort((a,b)=>rank(a.id)-rank(b.id)))row(r.title,r.last,()=>enter(r.id),pins.includes(r.id)?'고정':r.mark,r.alert)
   setupSearch()
   return
  }
  const pending=$('roomSend').firstChild
  if(pending?.dataset?.chatRoom&&pending.dataset.chatRoom!==room?.id){
   drafts.set(pending.dataset.chatRoom,pending);pending.remove()
   if(drafts.size>10)drafts.delete(drafts.keys().next().value)
  }
  if(!room){thread.dataset.room='';return}
  const meta=$('roomMeta'),lines=$('roomLines'),send=$('roomSend')
  const changed=thread.dataset.room!==room.id
  thread.dataset.room=room.id
  meta.replaceChildren()
  put(meta,'strong',room.title)
  put(meta,'small',room.place+' · '+[...room.ids].map(byId).join(', ')+' · '+(room.status||room.open[0]?.status||'종료'))
  if(room.group&&room.round){
   const meeting=room.place==='회의실'
   const summary=put(meta,'details','')
   put(summary,'summary',(meeting?'안건과 결론':'대화 목적')+' · '+cut(room.round.topic,32))
   put(summary,'p',room.round.topic)
   if(meeting)put(summary,'p','결론 · '+(room.round.conclusion||'아직 기록된 결론이 없습니다.'))
  }
  const bottom=changed||lines.scrollHeight-lines.scrollTop-lines.clientHeight<80
  const before=lines.scrollTop
  const expanded=new Set([...lines.querySelectorAll('details[open]')].map(e=>e.dataset.seq))
  const prior=changed?Infinity:lines.querySelectorAll('.bubbleRow').length
  lines.replaceChildren()
  for(const [i,m] of room.lines.entries()){
   const row=put(lines,'div','','bubbleRow'+(m.name==='대표'?' self':''))
   if(i>=prior)row.classList.add('newBubble')
   const label=put(row,'small',m.name+(m.to?' → '+m.to:'')+'  '+chatDate(m.at))
   if(m.model)label.title=m.model
   chatDocs.render(row,m.text||'',i,!changed&&expanded.has(String(i)))
   if(m.ref&&!room.group&&m.ref.reply&&m.name===m.ref.recipient)put(row,'button','이어 묻기').onclick=()=>ask(m.ref)
  }
  if(room.open.length)put(lines,'small',(byId(room.open[0].to))+' · '+room.open[0].status,'waitingRoom')
  lines.scrollTop=bottom?lines.scrollHeight:before
  if(room.group&&!room.open.length&&send.firstChild?.dataset?.chatRoom===room.id)return
  send.replaceChildren()
  if(room.card)put(send,'button','업무 카드 열기','option').onclick=()=>detail(room.card)
  else if(room.kind==='secretary')put(send,'button','비서실에서 보기','option').onclick=()=>{secretaryUI.select(room.order);enter('secretary')}
  else if(room.kind)put(send,'button',room.kind==='project'?'수정안 확인':'모델 협업 열기','option').onclick=()=>room.kind==='project'?openProjectDesk():openModelDialogue()
  else if(room.group&&!room.open.length){
   if(drafts.has(room.id)){send.append(drafts.get(room.id));drafts.delete(room.id);return}
   const form=put(send,'form','','groupReply')
   form.dataset.chatRoom=room.id
   const area=put(form,'textarea','')
   area.required=true;area.rows=2;area.maxLength=1400;area.placeholder='메시지 · AI 응답 '+(room.ids.size+1)+'회'
   area.setAttribute('aria-label','그룹 메시지')
   const foot=put(form,'div','','groupActions')
   chatDocs.bind(area,foot,7400)
   const submit=put(foot,'button','전송','primary')
   area.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit()}}
   form.onsubmit=async e=>{
    e.preventDefault()
    if(submit.disabled)return
    submit.disabled=true
    try{
     const text=chatDocs.read(area)
     if(!await checkTransfer(room.ids,text))return
     await api('room-group',{room:room.id,text})
     chatDocs.clear(area);area.value=''
     await refresh()
    }catch(error){err(error)}finally{submit.disabled=false}
   }
  }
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
  chatDocs.bind($('roomText'),$('roomPost'),group?7400:1400)
  $('roomPost').onsubmit=async e=>{
   e.preventDefault()
   const btn=e.target.querySelector('.primary');btn.disabled=true
   try{
    const text=chatDocs.read($('roomText'))
    if(!await checkTransfer(group?group.ids:[to.value],text))return
    const v=group?await api('room-group',{room:group.id,text}):await api('room-ask',{to:to.value,thread:ref?.id,text})
    modal.close();await refresh()
    if(!group)enter(rooms.find(r=>r.open.some(m=>m.id===v.id))?.id||'')
   }catch(e){err(e)}finally{btn.disabled=false}
  }
 }
 return {deskJobs:()=>extra.desk?.jobs||[],init,paint,enter,updateDesk(data){generation++;extra.rev="";extra.desk=data;paint()},async seeDialogue(){try{const seq=++generation,next=await localAction('room-feed');if(seq!==generation)return;if(!next.dialogue)throw Error('대화 기록을 확인하세요.');generation++;extra=next;modal.close();enter('dialogue'+extra.dialogue.id)}catch(e){err(e)}},collect,move,dest,ownTitle,listRooms,ask,newRoom,reset(){active='';lastKey=''},motion:()=>targets.size||routes.size,clear:()=>routes.clear()}
})()
