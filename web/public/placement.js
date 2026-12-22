(()=>{
 let drag,busy=false,hide
 const toast=put(document.body,'div','','placementNotice')
 toast.setAttribute('role','status');toast.hidden=true
 const tag=put(document.body,'div','','placementTag');tag.hidden=true
 const carpet=put(roomEl,'div','','placementCarpet');carpet.hidden=true
 function note(text){
  clearTimeout(hide);toast.textContent=text;toast.hidden=false
  hide=setTimeout(()=>toast.hidden=true,3000)
 }
 const inside=(e,r)=>e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom
 const seat=i=>$('seats').children[i]
 function at(e){
  const rect=roomEl.getBoundingClientRect()
  if(!inside(e,rect))return null
  // Pointer capture keeps the original event target, so use current screen geometry.
  const direct=document.elementsFromPoint(e.clientX,e.clientY).find(el=>el.matches('#seats .teamHead'))
  const self=drag.person.id
  if(direct){
   const lead=visibleTeam[direct.dataset.i]
   return lead.id===self?null:{lead}
  }
  for(const sign of signs){
   const level=levels.indexOf(sign.plate.textContent)
   if(workAreas.includes(level)&&inside(e,sign.plate.getBoundingClientRect()))return {level,sign:sign.plate}
  }
  const ray=vec((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height,0).unproject(camera)
  const dir=camera.getWorldDirection(vec())
  const point=y=>ray.clone().addScaledVector(dir,(y-ray.y)/dir.y)
  const floor=point(.05),desk=point(1.04)
  if(staffRank(drag.person)!=='팀장'){
   for(const v of teamViews.values()){
    const hit=Math.abs(floor.x-v.cx)<=v.halfW&&Math.abs(floor.z-v.cz)<=v.halfD
    if(hit)return {lead:visibleTeam[v.lead]}
   }
   for(const v of teamViews.values()){
    const [x,z]=homes[v.lead]
    if(Math.abs(desk.x-x)<=2.7&&Math.abs(desk.z-z)<=1.85)return {lead:visibleTeam[v.lead]}
   }
  }
  const zone=floorZones.find(([,l,r,b,f])=>floor.x>=l&&floor.x<=r&&floor.z>=b&&floor.z<=f)
  if(!zone)return null
  const level=zone[0]
  if(level===drag.person.level)return null
  return {level,sign:signs.find(s=>s.plate.textContent===levels[level])?.plate}
 }
 function clearTarget(){
  drag?.mark?.classList.remove('placementTarget')
  carpet.hidden=true
 }
 function highlight(target){
  clearTarget()
  const v=teamViews.get(target?.lead?.id)
  drag.mark=v?seat(v.lead):target?.sign
  drag.mark?.classList.add('placementTarget')
  if(!v)return
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
   const p=vec(v.cx+a*v.halfW,.06,v.cz+b*v.halfD).project(camera)
   return (p.x+1)*50+'% '+(1-p.y)*50+'%'
  })
  carpet.style.clipPath='polygon('+corners.join(',')+')'
  carpet.hidden=false
 }
 function cancel(){
  if(!drag)return
  clearTarget();tag.hidden=true;drag=null
  roomEl.classList.remove('placing')
 }
 // Run ahead of both camera controls and the Windows shell's department-only handler.
 window.addEventListener('pointerdown',e=>{
  if(e.button!==0||!['mouse','pen'].includes(e.pointerType)||drag||!admin()||state.off)return
  const label=e.target.closest?.('#seats .seat')
  const person=label&&visibleTeam[label.dataset.i]
  if(person?.kind!=='guest')return
  e.stopPropagation();moved=false
  if(busy){note('이전 배정을 저장하고 있어요.');return}
  drag={pointer:e.pointerId,person,office:state.officeCode,version:state.staffVersion||0,x:e.clientX,y:e.clientY}
 },true)
 window.addEventListener('pointermove',e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  e.stopPropagation()
  if(!drag.started){
   if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return
   drag.started=true;moved=true;roomEl.classList.add('placing')
   if(roomEl.isConnected&&e.buttons)try{roomEl.setPointerCapture(e.pointerId)}catch{}
  }
  const target=at(e),lead=target?.lead
  highlight(target)
  const p=drag.person
  const rank=staffRank(p)
  const linked=Object.values(state.org||{}).filter(r=>r.parent===p.id)
  const count=linked.filter(r=>r.rank==='직원').length
  const transfer=(rank==='직원'?'':' · '+rank+' → 직원')+(count?' · 직원 '+count+'명 함께 이동':'')+(linked.length>count?' · 산하 팀장은 대표 직속으로':'')
  const label=lead?lead.name+' 팀 직속'+transfer:target?levels[target.level]+(staffRank(p)==='팀장'?' · 직속 직원 함께 이동':state.org?.[p.id]?.parent?' · 팀 배정 해제':''):staffRank(p)==='직원'?'팀장이나 부서 위에 놓으세요':'부서 위에 놓으세요'
  tag.textContent=p.name+' → '+label
  tag.hidden=false
  tag.style.background=target?'#1266ce':'#41536b'
  tag.style.left=Math.max(6,Math.min(innerWidth-tag.offsetWidth-8,e.clientX+14))+'px'
  tag.style.top=Math.max(6,Math.min(innerHeight-tag.offsetHeight-8,e.clientY+15))+'px'
 },true)
 window.addEventListener('pointerup',async e=>{
  if(!drag||drag.pointer!==e.pointerId)return
  const {person,office,version,started}=drag
  const target=started&&at(e)
  cancel()
  if(!started)return
  e.preventDefault();e.stopPropagation()
  if(!target||office!==state.officeCode)return
  const lead=target.lead
  if(lead&&state.org?.[person.id]?.parent===lead.id&&person.level===lead.level){note(person.name+' · 이미 '+lead.name+' 팀 직속이에요.');return}
  const oldRank=staffRank(person)
  busy=true
  try{
   await api('board',{action:'place',id:person.id,parent:lead?.id||'',level:target.level,staffVersion:version,expectedOffice:office})
   await refresh()
   if(lead&&(state.org?.[person.id]?.parent!==lead.id||state.org[person.id].rank!=='직원'))throw Error('배정 상태를 다시 확인해 주세요.')
   note(person.name+' → '+(lead?lead.name+' 팀 직속 배정 완료'+(oldRank==='직원'?'':' · '+oldRank+' → 직원'):levels[target.level]+' 이동 완료'))
  }catch(error){note(error.message);await refresh()}finally{busy=false}
 },true)
 window.addEventListener('blur',cancel)
 window.addEventListener('pointercancel',cancel,true)
 window.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()})
})()
