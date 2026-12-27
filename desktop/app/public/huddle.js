function publicationRecords(body,p,save){
 const versions={}
 const list=put(body,'details','')
 const count=Object.keys(p.channelRecords||{}).length
 list.open=!!count&&!p.posted
 put(list,'summary','직접 게시한 글 기록 · '+count+'/3')
 put(list,'small','대표가 직접 확인한 공개 주소입니다. 게시나 외부 조회는 하지 않습니다. 기록을 시작하면 세 채널 모두 저장한 뒤 완료할 수 있습니다.')
 for(const i of [1,2,3]){
  const old=p.channelRecords?.[i]
  versions[i]=old?.at||0
  const label=put(list,'label',p.steps[i].name)
  if(old)put(label,'small',new Date(old.at).toLocaleString()+' · '+old.url)
  if(p.posted||!save)continue
  const field=put(label,'input','')
  field.type='url';field.maxLength=400;field.placeholder='https://…';field.value=old?.url||''
  const button=put(list,'button',old?'주소 정정':'게시 주소 기록','option')
  button.onclick=async()=>{
   if(!field.value||!field.reportValidity())return field.focus()
   if(!await inlineCheck(p.steps[i].name+'에 게시한 글이 맞나요?\n'+field.value))return
   button.disabled=true
   try{await save({id:p.id,index:i,url:field.value,previous:versions[i],confirm:true})}catch(e){err(e)}finally{button.disabled=false}
  }
 }
 return versions
}
;(()=>{
 const steps=['조사 카드','네이버 블로그','구글 블로그','인스타 카드뉴스','통합 검수','총괄 보고']
 const channels=[null,'네이버 블로그','구글 블로그','인스타그램']
 function showOwners(body,ids){
  const groups=new Map()
  for(const i of [1,2,3]){
   const id=ids[i],key=id||''
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(i===3?'인스타그램':steps[i])
  }
  const list=put(body,'div','','channelOwners')
  for(const [key,labels] of groups){
   const row=put(list,'div','')
   put(row,'strong',key?name(key):'담당자 미지정')
   put(row,'span',labels.join(' · '))
  }
  return list
 }
 const partners=['쿠팡 파트너스','토스쇼핑','네이버 쇼핑 커넥트']
 const members=()=>team.filter(a=>a.kind==='guest')
 const cli=a=>['codex','agy'].includes(a.provider)
 const name=id=>members().find(a=>a.id===id)?.name||'재배정 필요'
 const active=()=>state.pilot&&!state.pilot.archived
 function action(el,label,fn,primary=false){
  const b=put(el,'button',label,primary?'primary':'')
  b.type='button'
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){err(e)}finally{b.disabled=false}}
  return b
 }
 function choose(el,title,all,id){
  const f=put(put(el,'label',title),'select','')
  f.add(new Option('선택',''))
  for(const a of all)f.add(new Option(a.name+(devMode&&cli(a)?(a.provider==='agy'?' · Antigravity':' · Codex'):'')+(cli(a)?(connected(a)?'':' · 접속 대기'):' · '+(replyPeriod(a)||30)+'분'),a.id))
  f.value=id||''
  return f
 }
 function input(el,title,limit,multi=false){
  const f=put(put(el,'label',title),multi?'textarea':'input','')
  f.maxLength=limit
  return f
 }
 async function submit(op,d){
  await api(op,{...d,expectedOffice:state.officeCode})
  await refresh()
 }
 function recommend(i){
  const roster=members(),local=roster.filter(cli),external=roster.filter(a=>!cli(a))
  const named=(list,re)=>list.find(a=>re.test(a.initialName||a.name))
  const lead=i===4?named(local,/Gneon(?!.*검토)/i)||local.find(a=>state.org?.[a.id]?.rank==='총괄이사'):external.find(a=>channels[i]&&a.channel===channels[i])||named(external,[/병민|pickle|피클/i,/버드|bird/i,/제미나이|gemini/i,/박춘수|뮤즈|muse/i,/검수/,/dot|닷/i][i])
  const pick=(provider,re,review=false)=>{
   const pool=local.filter(a=>a.provider===provider&&a.id!==lead?.id)
   return pool.sort((a,b)=>score(b)-score(a))[0]
   function score(a){return 10*Number(connected(a))+5*Number(!!lead&&state.org?.[a.id]?.parent===lead.id)+4*Number(re.test(a.name))+2*Number(review===/검토/.test(a.name))}
  }
  const codex=[0,1,4,5].includes(i)
  const w=i===4?pick('codex',/검토/,true):codex?pick('codex',i===0?/테라/:/^GPT-SOL$/i):pick('agy',/^Gemini$/i)
  const r=pick(codex?'agy':'codex',/검토/,true)
  return {id:lead?.id,crew:{writer:w?.id,reviewer:r?.id}}
 }
 function assign(el,i,plan){
  const row=put(el,'div','','hGrid'),local=members().filter(cli)
  const lead=choose(row,'책임자',i<4?members().filter(a=>!cli(a)):members(),plan.id)
  const w=choose(row,'초안',local,plan.crew?.writer)
  const r=choose(row,'교차 검토',local,plan.crew?.reviewer)
  return ()=>{
   const pair=[w.value,r.value].map(id=>local.find(a=>a.id===id))
   if(!lead.value||!pair[0]||!pair[1]||pair[0].provider===pair[1].provider||[w.value,r.value].includes(lead.value))throw Error(steps[i]+'에서 책임자와 서로 다른 구독의 작성자·검토자를 구분하세요.')
   return {person:lead.value,writer:w.value,reviewer:r.value}
  }
 }
 function fold(parent,label){
  const box=put(parent,'details','','hFold')
  put(box,'summary',label)
  return box
 }
 function setup(body){
  const saved=state.pipelineDefaults||{}
  put(body,'h3',(saved.focus||'IT')+' 수익 파이프라인')
  const owners=put(body,'div','')
  const start=action(body,'소재부터 팀에 맡기기',launch,true)
  const hint=put(body,'small','')
  const direct=fold(body,'소재 직접 지정')
  const title=input(direct,'소재',60)
  title.placeholder='예) 20만 원대 무선청소기 비교'
  title.className='topic'
  const src=input(direct,'조사 자료 (없으면 조사팀이 수집)',650,true)
  const options=fold(body,'콘텐츠 제작 규칙')
  const focus=input(options,'운영 분야',70);focus.value=saved.focus||'IT'
  const chooseTopic=put(put(options,'label','소재 선택'),'select','')
  chooseTopic.add(new Option('조사팀 1순위로 바로 제작','auto'))
  chooseTopic.add(new Option('후보를 보고 직접 선택','pick'))
  chooseTopic.value=saved.mode||'auto'
  const sourceLine=put(options,'label','','hCover')
  const sources=put(sourceLine,'input','');put(sourceLine,'span','IT 공식 발표 수집 · 삼성전자, Apple, Windows')
  sources.type='checkbox';sources.checked=saved.sources??true
  const extra=put(put(options,'label','조사 대기 중 추가 업무 '),'select','')
  for(const n of [0,2,4])extra.add(new Option(n?'최대 '+n+'건':'사용 안 함',String(n)))
  extra.value=String(saved.extraLimit??4)
  put(options,'small','동료 질문과 위임은 프로젝트당 합계 6건까지입니다. 실제 구독 사용량과 별도로 집계합니다.')
  const accounts=fold(options,'채널 정보와 공통 지침')
  put(accounts,'p','담당자가 이미 사용하는 계정을 적어 주세요. 비밀번호는 입력하지 마세요. 로그인은 직원의 실행 환경에서 유지해야 합니다.')
  const account=input(accounts,'인스타그램 아이디',31);account.value=saved.account||''
  const handles={}
  for(const [key,label] of Object.entries({naver:'네이버 블로그',google:'구글 블로그'})){
   handles[key]=input(accounts,label+' 주소 또는 이름',160);handles[key].value=saved.handles?.[key]||''
  }
  const guide=input(accounts,'추가 편집 지침',600,true);guide.value=saved.guide||''
  const coverage=put(options,'label','','hCover')
  const cover=put(coverage,'input','');cover.type='checkbox';cover.checked=!!saved.cover
  put(coverage,'span','PC 미접속 시 외부 책임자에게 업무와 자료 전달')
  const roster=fold(options,'직원별 역할과 배정')
  const plans=steps.map((label,i)=>{
   const box=put(roster,'section','','hStep')
   put(box,'h4',label)
   put(box,'p',state.workRules[i])
   const plan=saved.teams?.[i]
   return assign(box,i,plan&&[plan.id,plan.crew.writer,plan.crew.reviewer].every(id=>members().some(a=>a.id===id))?plan:recommend(i))
  })
  function updateOwners(){
   owners.replaceChildren()
   showOwners(owners,Array.from(roster.querySelectorAll('.hStep'),row=>row.querySelector('select').value))
  }
  roster.addEventListener('change',updateOwners)
  updateOwners()
  const roles=fold(roster,'개인별 담당 업무')
  for(const a of state.huddle.staff){put(roles,'h4',a.name);put(roles,'p',a.mandate)}
  put(options,'small','시작할 때 설정을 저장해 다음 프로젝트에 적용합니다.')
  function sync(){
   start.textContent=title.value.trim()?'이 소재로 제작 시작':chooseTopic.value==='pick'?'소재 후보 받기':'소재부터 팀에 맡기기'
   hint.textContent='조사와 준비를 함께 시작합니다. 최종 승인 후 직접 게시하세요.'
   if(title.value.trim())direct.append(start,hint)
   else{body.insertBefore(start,direct);body.insertBefore(hint,direct)}
  }
  title.oninput=chooseTopic.onchange=sync
  direct.ontoggle=()=>{if(!direct.open&&title.value.trim()){body.insertBefore(start,direct);body.insertBefore(hint,direct);start.textContent=title.value.trim().slice(0,16)+' · 제작 시작'}else sync()}
  sync()
  async function launch(){
   if(src.value.trim()&&!title.value.trim()){direct.open=true;title.focus();throw Error('자료를 사용할 소재를 입력하세요.')}
   let teams
   try{teams=plans.map(read=>read())}catch(e){options.open=roster.open=true;roster.scrollIntoView({block:'nearest'});throw e}
   const mode=title.value.trim()?'direct':chooseTopic.value
   const external=members().filter(a=>!cli(a)&&teams.some(t=>t.person===a.id))
   if(external.length){
    const recipients=teams.map((t,i)=>steps[i]+' → '+name(t.person)).join('\n')
    const materials=[title.value||'소재 조사',focus.value,src.value,guide.value,account.value,...Object.values(handles).map(x=>x.value)].filter(Boolean).join('\n')
    if(!await inlineCheck('단계별 책임자\n'+recipients+'\n외부 수신자'+(cover.checked?' 및 대체 배정 후보':'')+' · '+external.map(a=>a.name).join(', ')+'\n전달 범위 · 업무 지침, 단계별 결과와 다음 자료\n'+materials+'\n업무를 전달할까요? 게시하지 않습니다.'))return
   }
   await submit('company',{op:'start',sources:sources.checked,extraLimit:Number(extra.value),teams,cover:cover.checked,ids:teams.map(t=>t.person),mode,selection:chooseTopic.value,focus:focus.value,account:account.value,handles:Object.fromEntries(Object.entries(handles).map(([key,node])=>[key,node.value])),guide:guide.value,title:title.value.trim()||'소재 조사 중',source:src.value,urls:['','','']})
   open()
  }
 }
 function operations(body,p){
  const f=p.flow
  const waiting=(f.ideas&&!f.selected)||(f.research&&f.research.status!=='완료')
  const picking=f.options&&!f.selected
  const jobs=Object.entries(f).filter(([,v])=>v?.id&&v?.status)
  const names={ideas:'소재 발굴',research:'출처 조사',instagram:'인스타 운영',metrics:'인스타 성과',summary:'경영실 결산'}
  const label=k=>names[k]||(k.startsWith('after')?'게시 성과':'채널 운영')
  const prep=state.huddle.messages.filter(m=>m.project===p.id&&m.prep)
  if(prep.length&&p.steps[0].status!=='완료'){
   const box=put(body,'div','','hStep')
   put(box,'strong','직원 간 협업 · '+prep.filter(m=>m.reply).length+' / '+prep.length+'건 답변')
   for(const m of prep.filter(m=>m.status!=='취소').slice(-3))put(box,'p',m.by+' → '+m.recipient+' · '+m.prep+' · '+m.status)
  }
  if(picking){
   put(body,'strong','제작할 소재를 선택하세요.')
   f.options.forEach((v,choice)=>{
    const item=put(body,'div','','hStep')
    put(item,'h4',v.title);put(item,'p',v.reason)
    const link=put(item,'a','근거 확인');link.href=v.url;link.target='_blank';link.rel='noopener noreferrer'
    action(item,'이 소재로 제작',async()=>{await submit('company',{op:'pick',id:p.id,request:f.ideas.id,choice});open()},true)
   })
  }else if(waiting){
   const j=f.research||f.ideas
   put(body,'strong',j.name+' · '+(f.selected?'출처 조사':f.ideas?'소재 발굴':'출처 조사')+' · '+j.status,'hNext')
   put(body,'p','담당자가 업무함을 확인하면 이어집니다. 연결된 실무 직원은 먼저 준비하고 서로 검토합니다.')
  }
  const panel=fold(body,p.posted?'채널별 성과와 경영실 결산':'직원별 운영 현황')
  for(const [kind,j] of jobs){
   const title=j.channels?.map(k=>({naver:'네이버',google:'구글'})[k]).join('·')
   const detail=fold(j.issue?body:panel,j.name+' · '+(title||'')+' '+label(kind)+' · '+j.status)
   if(j.issue){detail.open=true;put(detail,'p',j.issue)}
   if(j.status==='업무함 대기'){
    const person=members().find(a=>a.id===j.to)
    put(detail,'p','요청 후 '+Math.max(0,Math.floor((state.now-j.time)/60000))+'분'+(person&&replyPeriod(person)?' · 업무함 확인 주기 '+replyPeriod(person)+'분':''))
   }
   if(j.text)put(detail,'pre',j.text)
   if(kind==='research'&&p.source)put(detail,'pre',p.source)
   if(kind==='ideas'&&f.selected)put(detail,'p',f.selected.title+' · '+f.selected.reason)
   if(['업무함 대기','확인 필요'].includes(j.status)&&!p.approved){
    const who=choose(detail,'조사 담당',members().filter(a=>!cli(a)),j.to)
    action(detail,'다시 요청',async()=>{await submit('company',{op:'rerun',id:p.id,kind,person:who.value,request:j.id});open()})
    if(kind==='research'){
     const manual=fold(detail,'조사 자료 직접 보완')
     const source=input(manual,'조사일(YYYY.MM.DD) · 수치 · https 원문 주소',5000,true)
     action(manual,'이 자료로 이어서 제작',async()=>{await submit('company',{op:'supply',id:p.id,kind,request:j.id,source:source.value});open()})
    }
    if(kind==='instagram'||j.channels)action(detail,'채널 사전 조사 생략',async()=>{await submit('company',{op:'omit',id:p.id,kind,request:j.id});open()})
   }
  }

  if(waiting)action(panel,'프로젝트 중지',async()=>{if(await inlineCheck('대기 중인 요청을 취소하고 보관할까요?')){await submit('company',{op:'archive',id:p.id,cancel:true});open()}})
  return waiting
 }

 function artwork(box,t,p){
  if(t.imageMissing)put(box,'p','이전 사무실에 저장된 원본 이미지는 별도로 확인하세요.')
  if(!t.cardKey&&!t.slides)return
  const gallery=put(box,'div','','cardGallery')
  for(let i=0;i<5;i++){
   const frame=put(gallery,'div','')
   const a=put(frame,'a','')
   a.download='IT-'+(i+1)+(t.cardKey?'':'.png')
   const img=put(a,'img','')
   img.alt='인스타 카드 '+(i+1)
   if(t.cardKey)fetch('/api/card?key='+t.cardKey+'_'+i).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(blob=>{img.src=a.href=URL.createObjectURL(blob)}).catch(()=>img.alt='원본 이미지 확인 필요')
   else{
    const draw=()=>{if(img.isConnected)img.src=a.href=cardPNG(t.slides[i],i,p)}
    if(document.fonts)document.fonts.ready.then(draw);else draw()
   }
   put(a,'span',(i+1)+'장 저장')
  }
 }
 function cardPNG(slide,i,p){
  const c=document.createElement('canvas');c.width=1080;c.height=1350
  const g=c.getContext('2d'),dark=i===0||i===4,ink=dark?'#ffffff':'#132446',accent=dark?'#80f2d0':'#1c53d0'
  g.fillStyle=dark?'#10234c':'#f2f6ff';g.fillRect(0,0,1080,1350)
  function write(text,y,size,color,maxLines){
   let lines=[]
   for(;size>20;size-=2){
    g.font='700 '+size+'px Pretendard, sans-serif'
    lines=['']
    for(const ch of text){
     if(g.measureText(lines.at(-1)+ch).width>900)lines.push('')
     lines[lines.length-1]+=ch
    }
    if(lines.length<=maxLines&&!(lines.length>1&&lines.at(-1).trim().length<4&&size>32))break
   }
   g.fillStyle=color
   lines.forEach((v,n)=>g.fillText(v.trim(),85,y+n*size*1.28))
  }
  const ad=p.urls.some(Boolean)?'제휴 링크 포함 · 구매 시 수수료를 받을 수 있습니다':''
  write(ad,60,30,ink,1)
  write(['구매 가이드','핵심 사양','가격 비교','사용 전 확인','추천 대상'][i]+'     /     0'+(i+1)+'     05',150,36,accent,1)
  g.save();g.translate(540,416);g.rotate(-.3+i*.22)
  for(let k=0;k<5;k++){
   g.strokeStyle=accent;g.lineWidth=8;g.globalAlpha=.25+.15*k
   g.beginPath();g.ellipse(0,0,315-25*k,84+15*k,k*.3,0,2*Math.PI);g.stroke()
  }
  g.restore()
  write(slide.title,758,78,ink,2)
  write(slide.copy,990,48,ink,5)
  write((p.flow.account?'@'+p.flow.account+'    ·    ':'')+'AI 활용 카드뉴스',1290,29,accent,1)
  return c.toDataURL('image/png')
 }
 function project(body){
  if(devMode)return devPanel(body)
  if(!active()){
   setup(body)
   if(state.reports?.length){
    const archive=fold(body,'지난 프로젝트')
    for(const report of state.reports){
     const item=put(archive,'details','')
     put(item,'summary',(report.title==='소재 조사 중'?'콘텐츠 프로젝트':report.title)+' · '+(report.posted?'게시 완료':'취소됨'))
     if(report.channelRecords)publicationRecords(item,report)
     if(!report.posted){
      const last=report.steps?.find(t=>t.status!=='완료')
      const stage=report.stop?.stage||(report.flow&&!report.flow.selected?'소재 조사·선택':last?.name)
      put(item,'p','멈춘 단계 · '+(stage||'기록 없음')+' / 취소 이유 · '+(report.stop?.reason||'기록 없음'))
      if(report.stop?.issue)put(item,'p','취소 전 마지막 오류 · '+report.stop.issue)
      const replies=state.huddle.messages.filter(m=>m.project===report.id&&m.reply)
      if(replies.length)action(item,'남은 팀 답변 '+replies.length+'건 보기',()=>{modal.close();conversations.enter(report.id)})
      else if(!report.flow?.summary?.text&&!report.steps.some(t=>t.text||t.output))put(item,'p','보존된 결과가 없어요.')
     }
     if(report.amounts)put(item,'p','수익 합계 '+report.amounts.reduce((a,b)=>a+b,0).toLocaleString()+'원')
     if(report.approved&&report.assist&&isDesktopPC)action(item,'승인본 폴더 열기',()=>localAction('approved',{id:report.id}))
     if(report.flow?.summary?.text)put(item,'pre',report.flow.summary.text)
     for(const t of report.steps)if(t.text||t.output){put(item,'h4',t.name);put(item,'pre',t.output||t.text);if(t===report.steps[3])artwork(item,t,report)}
    }
   }
   return
  }
  const p=state.pilot
  put(body,'h3',p.title)
  put(body,'p',(p.posted?'게시까지 총 ':'시작 후 ')+Math.max(0,Math.ceil(((p.posted||state.now)-p.started)/60000))+'분 · '+p.steps.filter(t=>t.status==='완료').length+' / 6 완료')
  showOwners(body,p.steps.map(t=>t.id))
  if(p.assist){
   const a=p.assist,ev=p.evidence
   const count=ev?.rows.length||0
   const summary=fold(body,(a.sources?(ev?'공개 자료 '+count+'건':p.steps[0].status==='완료'?'조사 종료':'공개 자료 확인 중'):'협업 기록')+' · 추가 배정 '+a.used+'/'+a.limit+' · 질문과 위임 '+a.questions+'/6')
   if(ev){
    put(summary,'small','수집 '+new Date(ev.at).toLocaleString('ko-KR')+' · 제조사 발표입니다. 구매 수요와 가격은 별도 확인하세요.')
    for(const r of ev.rows){
     const link=put(summary,'a',r.name+' · '+r.title,'hStep')
     if(/^https:\/\/(news\.samsung\.com|www\.apple\.com|blogs\.windows\.com)\//.test(r.url)){link.href=r.url;link.rel='noopener noreferrer';link.target='_blank'}
     link.style.display='block'
     if(r.excerpt)put(summary,'p',r.excerpt)
    }
    for(const signal of ev.signals||[])put(summary,'p',signal)
    if(ev.missing.length)put(summary,'p','수집하지 못한 출처 · '+ev.missing.join(', '))
   }
   for(const m of state.huddle.messages.filter(m=>m.project===p.id&&(m.fork||m.parent||m.prep==='추가 조사'||m.prep==='경영실 취합'))){
    const item=fold(summary,m.by+' → '+m.recipient+' · '+(m.prep||(m.fork?'위임':'질문'))+' · '+m.status)
    put(item,'pre',m.reply||m.issue||m.body)
   }
  }
  if(p.flow&&operations(body,p))return
  const pending=p.steps.filter(t=>t.status==='확인 필요')
  if(p.steps[0].crew){
   const ready=p.steps.every(t=>t.status==='완료')
   const working=p.steps.filter(t=>t.status!=='완료'&&t.status!=='대기')
   const next=p.posted?(p.flow?.summary?.text?'경영실 결산 완료':p.flow?'게시 완료 · 성과 확인 중':'게시 완료'):p.approved?'승인 완료 · 세 채널에 직접 게시해 주세요.':pending.length?'확인 필요 · '+pending.map(t=>t.name).join(', '):ready?'원고를 확인하고 승인해 주세요.':working.length===1?working[0].name+' · '+working[0].status:working.length+'개 작업 진행 중'
   put(body,'strong',next,'hNext')
   const progress=put(body,'progress','');progress.max=p.steps.length;progress.value=p.steps.filter(t=>t.status==='완료').length;progress.setAttribute('aria-label','완료 단계')
   const results=fold(body,ready?'원고와 검수 결과':'단계별 진행 상황')
   const manage=fold(body,'프로젝트 관리')
   put(manage,'p','대체 배정 '+(p.backups?.length?'켜짐':'꺼짐'))
   for(const r of (p.returns||[]).slice(-4))put(manage,'p',r.by+' 반려 · '+steps[r.index]+' · '+r.why)
   for(const [i,url] of p.urls.entries())if(url)put(results,'pre',partners[i]+' · '+url)
   if(!p.approved&&ready){
    if(p.flow){
     const links=fold(body,'제휴 링크 추가 · 변경')
     const fields=partners.map((name,i)=>{const el=input(links,name,300);el.value=p.urls[i];return el})
     put(links,'p','실제 발급받은 링크만 입력하세요. 세 채널의 고지와 링크가 바뀌며 검수와 보고를 다시 요청합니다.')
     action(links,'반영 후 재검수',async()=>{await submit('company',{op:'links',id:p.id,version:p.version,urls:fields.map(el=>el.value.trim())});open()})
     results.before(links)
    }
    put(results,'p','출처, 가격 기준일, 제휴 고지와 AI 표시를 확인하세요. 승인은 게시와 별개입니다.')
    action(results,'최종 승인',async()=>{
     if(!await inlineCheck('세 채널의 최종 원고를 확인하고 승인할까요?'))return
     await submit('company',{op:'approve',id:p.id,version:p.version});open()
    },true)
   }
   if(p.approved&&p.assist&&isDesktopPC)action(body,'승인본 폴더 열기',()=>localAction('approved',{id:p.id}))
   const records=p.approved&&publicationRecords(body,p,async d=>{await submit('company',{op:'channel-record',...d});open()})
   let url,repeat
   if(p.flow&&p.approved&&!p.posted){
    const after=fold(body,'게시 후 자동화')
    if(!p.channelRecords)url=input(after,'인스타 게시물 URL (선택)',300)
    const line=put(after,'label','','hCover')
    repeat=put(line,'input','');repeat.type='checkbox'
    put(line,'span','결산 완료 후 다음 프로젝트 1건 자동 시작')
    put(after,'small','현재 프로젝트를 보관하고 같은 팀이 새 소재를 조사합니다. 구독 사용량이 추가됩니다. 다음 글도 최종 승인이 필요합니다.')
   }
   if(p.flow?.repeat)action(body,'다음 프로젝트 자동 시작 취소',async()=>{await submit('company',{op:'stop-repeat',id:p.id});open()})
   if(p.flow?.repeatError)put(body,'p',p.flow.repeatError)
   if(p.approved&&!p.posted)action(body,p.flow?'게시 완료 · 성과 분석 요청':'직접 게시 완료 기록',async()=>{
    if(!await inlineCheck('각 채널에 링크를 넣고 모두 게시했나요?'))return
    await submit('company',{op:'posted',id:p.id,records,postUrl:url?.value,repeat:!!repeat?.checked});open()
   },true)
   if(p.posted){
    const sales=put(body,'details','')
    put(sales,'summary','수익 기록 · '+(p.amounts||[]).reduce((a,b)=>a+b,0).toLocaleString()+'원')
    const amounts=partners.map((label,i)=>{
     const f=input(sales,label+' (원)',10);f.type='number';f.min=0;f.value=p.amounts?.[i]||0;return f
    })
    action(sales,'수익 저장',async()=>{await submit('company',{op:'sales',id:p.id,amounts:amounts.map(f=>Number(f.value))});open()})
   }
   body.append(manage)
   results.id='hResults'
   action(manage,p.posted?'보관하기':'프로젝트 중지',async()=>{
    if(!await inlineCheck(p.flow&&Object.values(p.flow).some(j=>j?.status==='업무함 대기')?'대기 중인 요청과 다음 자동 시작을 취소하고 보관할까요?':'이 프로젝트를 닫고 결과를 보관할까요?'))return
    await submit('company',{op:'archive',id:p.id,cancel:!p.posted});open()
   })
  }
  if(!p.steps[0].crew)action(body,'기존 프로젝트 관리',()=>window.openRevenue?window.openRevenue():location.assign('/office.html?legacy=1'))
  if(!p.steps[0].crew){put(body,'p','기존 단독 프로젝트입니다. 완료·보관한 뒤 협업 프로젝트를 시작할 수 있어요.');return}
  const list=$('hResults')
  for(const [i,t] of p.steps.entries()){
   const box=put(t.status==='확인 필요'?body:list,'details','','hStep')
   if(t.status==='확인 필요'){list.before(box);box.open=true}
   const work=state.huddle.messages.find(m=>m.id===t.request)
   put(box,'summary',t.name+' · '+t.status+(work?' · '+work.recipient:''))
   if(work?.covered)put(box,'p',work.covered+' 대신 '+work.recipient+'에게 전달')
   if(t.issue)put(box,'pre',t.issue)
   if(i===3){
    if(t.cardKey)put(box,'p','직접 첨부한 이미지입니다. 승인 전 5장의 문구와 AI 표시, 광고 고지를 확인하세요.')
    artwork(box,t,p)
   }
   if(t.output){
    const output=put(box,'pre',t.output)
    if(p.approved&&i>=1&&i<=3)action(box,'게시용 문구 복사',async()=>{
     try{await navigator.clipboard.writeText(t.output);put(box,'small','복사했어요.')}
     catch{const range=document.createRange();range.selectNodeContents(output);const sel=getSelection();sel.removeAllRanges();sel.addRange(range);put(box,'small','선택한 내용을 복사하세요.')}
    })
   }
   const history=fold(box,'담당자와 작업 기록')
   put(history,'p',state.workRules[i])
   put(history,'p',['초안','교차 검토','책임자 확인'].map((phase,k)=>phase+' · '+name(t.authors?.[phase]||[t.crew.writer,t.crew.reviewer,t.id][k])).join('\n'))
   for(const [label,value] of [['초안',t.first],['검토',t.review],['수정 요청',t.changes]])if(value){put(history,'h4',label);put(history,'pre',value)}
   if(!p.approved){
    const options=put(box,'details','')
    put(options,'summary','수정 · 담당자 변경')
    if(i<=3&&t.status!=='대기'){
     const reason=input(options,'수정 지시',1200,true)
     action(options,'담당 팀에 반려',async()=>{
      if(!reason.value.trim())throw Error('수정할 내용을 입력하세요.')
      if(!await inlineCheck('이 단계와 관련된 후속 결과를 다시 작성할까요?'))return
      await submit('room-return',{project:p.id,index:i,request:t.request,reason:reason.value});open()
     })
    }
    const source=i===0?input(options,'조사 자료 보완',5000,true):null
    if(source)source.value=p.source
    const read=assign(options,i,t)
    action(options,'재배정하고 다시 요청',async()=>{
     const cfg=read()
     if(!await inlineCheck('이 단계와 후속 결과를 다시 작성할까요?'))return
     await submit('company',{op:'retry',id:p.id,index:i,source:source?.value,...cfg});open()
    })
   }
  }
  const approve=list.querySelector(':scope > button.primary')
  if(approve)list.append(approve)
 }
 function devPanel(body){
  const p=state.development,all=members().filter(a=>a.worker!==false).sort((a,b)=>Number(connected(b))-Number(connected(a))||Number(cli(b))-Number(cli(a)))
  const report=(box,item)=>{
   put(box,'p',item.goal)
   if(item.criteria)put(box,'p','완료 기준 · '+item.criteria)
   if(item.status==='완료'&&isDesktopPC){
    const result=item.steps.findLast(t=>t.type!=='audit'&&t.answer)
    if(result)action(box,'승인안으로 코드 작업 준비',()=>openProjectDesk([item.goal,item.criteria,result.answer].filter(Boolean).join('\n\n')))
   }
   for(const t of item.steps){
    if(!t.answer)continue
    const d=fold(box,t.label+' · '+t.name)
    if(t.type==='final'&&t.order)put(d,'p',t.order)
    put(d,'pre',t.answer)
    if(t===item.steps.at(-1)&&t.answer)d.open=true
   }
   if(item.steps.some(t=>t.answer))action(box,'개발 문서 저장',()=>{
    const text=[item.goal,...item.steps.filter(t=>t.answer).map(t=>'## '+t.label+' · '+t.name+'\n\n'+t.answer)].join('\n\n')
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
    a.download='SetTalk-Dev-'+item.id.slice(0,8)+'.md';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
   })
  }
  if(!p){
   put(body,'h3','개발 요청')

   if(!all.length){
    put(body,'p','이 사무실에는 아직 직원이 없어요. Codex와 Gemini를 각각 한 명씩 연결하면 서로 검토할 수 있어요.')
    action(body,'개발 직원 연결',()=>{modal.close();showSubscriptions()},true)
   }else{
    const goal=input(body,'만들 기능이나 오류를 적어 주세요.',4000,true)
    goal.placeholder='예) Spring 로그인에서 세션이 만료되면 작성 중인 글을 보존해 줘.\n관련 코드나 오류를 함께 붙여넣으세요.'
    goal.rows=5
    const criteria=input(body,'완료 기준 · 선택',600,true)
    criteria.placeholder='예) 기존 데이터 유지, 오류 시 복구, 테스트 방법 포함'
    const preset=put(body,'div','','devPresets')
    for(const [title,text] of [['기능 개발','요구사항별 동작, 예외 처리, 기존 기능 영향, 테스트 방법을 제시하세요.'],['버그 수정','재현 조건, 원인과 근거, 최소 수정안, 재발 방지 테스트를 제시하세요.'],['코드 검토','심각도와 위치, 재현 방법, 수정 제안과 미검증 항목을 구분하세요.']]){
     action(preset,title,()=>{const old=criteria.value;criteria.value=text;if(old)officeNotice('완료 기준을 바꿨습니다.',()=>{if(criteria.value===text)criteria.value=old})})
    }
    const lead=choose(body,'개발 총괄',all,all.some(a=>a.id===state.devLead)?state.devLead:'')
    lead.children[0].textContent='직접 배정 · 기존 4단계'
    const manual=put(body,'div','','devManual')
    const writer=choose(manual,'개발',all,(all.find(a=>connected(a)&&a.provider==='codex')||all[0]).id)
    const peer=choose(manual,'기획 · 검토',all,(all.find(a=>a.id!==writer.value&&connected(a)&&a.provider==='agy')||all.find(a=>a.id!==writer.value)||all[0]).id)
    const auditor=choose(body,'최종 독립 검증 · 선택',all,'')
    auditor.children[0].textContent='기존 검토 절차만 사용'
    put(body,'small','독립 검증을 지정하면 제작에 참여하지 않은 직원이 최종안과 기준을 대조합니다. 반려 시 최대 2회 자동 보완하며 AI 사용량이 늘어납니다.')
    const hint=put(body,'small','')
    const update=()=>{
     for(const o of auditor.options)o.disabled=!!o.value&&(lead.value?o.value===lead.value:[writer.value,peer.value].includes(o.value))
     if(auditor.selectedOptions[0]?.disabled)auditor.value=''
     manual.hidden=!!lead.value
     if(lead.value){
      hint.textContent=all.length===1?'총괄이 작성과 검토를 함께 맡아요.':'총괄이 개발실 직원 최대 3명에게 일을 나눠 맡기고 결과를 검토해요. 필요한 경우 한 번 더 수정을 요청해요.'
      return
     }
     hint.textContent=writer.value===peer.value?'한 명이 작성과 자체 검토를 모두 맡아요.':'담당자가 연결되면 단계별로 자동 전달돼요.'}
    lead.onchange=writer.onchange=peer.onchange=update;update()
    action(body,'개발 시작',async()=>{
     if(!goal.value.trim()||!lead.value&&(!writer.value||!peer.value))throw Error('요청과 담당자를 확인하세요.')
     await submit('development',{op:'start',goal:goal.value,criteria:criteria.value,auditor:auditor.value,...(lead.value?{lead:lead.value}:{writer:writer.value,reviewer:peer.value})});open()
    },true)
   }
  }else{
   const t=p.steps[p.index],m=state.huddle.messages.find(x=>x.id===t.request)
   const send=async(op,owner,text)=>{await submit('development',{op,id:p.id,index:p.index,request:t.request,owner,lead:p.lead,text});open()}
   const progress=put(body,'div','','devStatus')
   put(progress,'strong',p.status+' · '+t.label)
   put(progress,'small',p.steps.filter(x=>x.answer).length+' / '+p.steps.length+' 단계 완료'+(p.auditor?' · 독립 검증 '+name(p.auditor)+' · 자동 보완 '+(p.repairs||0)+'/2':''))
   const meter=put(progress,'progress','');meter.max=p.steps.length;meter.value=p.steps.filter(x=>x.answer).length
   meter.setAttribute('aria-label','개발 진행 단계')
   if(p.lead){
    put(body,'strong','개발 총괄 · '+name(p.lead))
    if(t.type!=='audit'&&p.status!=='검토 대기'&&all.some(a=>a.id!==p.lead&&a.id!==p.auditor)){
     const box=fold(body,'총괄 변경')
     const candidates=all.filter(a=>a.id!==p.lead&&a.id!==p.auditor)
     const pick=choose(box,'새 총괄',candidates,candidates[0].id)
     put(box,'small',t.type==='work'?'진행 중인 실무는 유지하고 결과 검토부터 새 총괄에게 맡겨요.':'총괄의 현재 요청을 취소하고 새 총괄에게 다시 맡겨요.')
     action(box,'변경하기',()=>send('lead',pick.value))
    }
    for(const x of p.steps.filter(x=>x.type==='work')){
     const msg=state.huddle.messages.find(q=>q.id===x.request)
     put(body,'p',x.name+' · '+(x.answer?'완료':msg?.status||'확인 필요')+' · '+x.order)
    }
   }
   if(p.status==='진행 중')put(progress,'small',t.name+' · '+(m?.status||'대기'))
   if(p.issue)put(body,'p',p.issue)
   report(body,p)
   if(p.status==='검토 대기'||t.type==='audit'&&t.answer?.startsWith('반려')){
    if(p.status==='검토 대기')action(body,'승인하고 기록에 저장',()=>send('finish'),true)
    const more=fold(body,'수정 요청')
    const reason=input(more,'담당자에게 전달할 내용',1000,true)
    action(more,'수정안 다시 받기',()=>{
     if(!reason.value.trim())throw Error('수정할 내용을 입력하세요.')
     return send('revise',null,reason.value)
    })
   }else if(t.type==='audit'){
    if(p.status==='확인 필요'){
     const pool=all.filter(a=>!p.steps.some(x=>x.type!=='audit'&&x.owner===a.id))
     if(pool.length){
      const next=choose(body,'검증 담당자',pool,pool[0].id)
      action(body,'독립 검증 다시 요청',()=>send('retry',next.value))
     }else put(body,'p','제작에 참여하지 않은 직원을 연결해 주세요.')
    }
   }
   else if(p.lead&&t.type!=='work'&&all.some(a=>a.id===p.lead)){
    action(body,'총괄에게 다시 요청',()=>send('retry',p.lead))
   }else if(p.lead&&t.type!=='work'&&all.length)put(body,'p','새 총괄을 선택하세요.')
   else if(all.length){
    const more=fold(body,'현재 단계 다시 맡기기')
    if(p.issue)more.open=true
    const pool=all.filter(a=>a.id!==p.auditor)
    const next=choose(more,'담당자',pool,pool.find(a=>a.id===t.owner)?.id||pool[0]?.id)
    action(more,'다시 요청',()=>send('retry',next.value))
   }else action(body,'개발 직원 연결',()=>{modal.close();showSubscriptions()})
   action(body,'업무 중단',async()=>{if(await inlineCheck('남은 단계를 중단할까요? 받은 답변은 기록에 남아요.'))await send('cancel')})
  }
  put(body,'small','입력한 자료로 수정안을 만듭니다. 실제 파일 수정, 테스트 실행, 배포는 하지 않아요. 비밀번호와 키는 제외하세요.')
  if(state.devHistory?.length){
   const past=fold(body,'최근 개발 기록 · '+state.devHistory.length)
   for(const item of state.devHistory)report(fold(past,item.status+' · '+item.goal.slice(0,45)),item)
  }
 }
 function signature(){
  if(!devMode)return JSON.stringify([state.pilot,state.huddle.messages.filter(m=>m.prep).map(m=>[m.id,m.status])])
  const p=state.development
  return JSON.stringify([p?.id,p?.index,p?.status,p?.lead,p?.steps.map(t=>[t.request,!!t.answer,state.huddle.messages.find(m=>m.id===t.request)?.status]),p?.steps[p.index].request,state.huddle.messages.find(m=>m.id===p?.steps[p.index].request)?.status,state.devHistory?.[0]?.id])
 }
 function open(){
  if(!state?.huddle)return
  show(devMode?'개발 협업실':'콘텐츠 제작','<div id="hRoom"><div id="hBody"></div></div>')
  const body=$('hBody')
  modal.scrollTop=0
  if(state.off){
   put(body,'p','현재 퇴근 상태입니다. 출근하면 업무를 다시 받을 수 있어요.')
   action(body,'출근하기',async()=>{await submit('company',{op:'shift',off:false});open()},true)
   body.dataset.project='off'
   return
  }
  project(body)
  if(isDesktopPC){const link=put($('hRoom'),'button','모델 협업','option');link.onclick=()=>openModelDialogue()}
  body.dataset.project=signature()
  const people=state.team.filter(a=>a.lessons?.length)
  if(people.length){
   const memory=fold($('hRoom'),'직원별 이전 업무 메모')
   for(const a of people){
    const box=fold(memory,a.name+' · '+a.lessons.length+'건')
    for(const x of a.lessons)put(box,'p',x.stage+' · '+x.title+' · '+x.text)
    action(box,'메모 지우기',async()=>{if(await inlineCheck(a.name+'의 참고 메모만 지울까요?')){await submit('clear-lessons',{id:a.id});open()}})
   }
  }
  action($('hRoom'),'팀 채팅 열기',()=>{openChat();conversations.listRooms()})
 }
 window.openHuddle=open
 window.syncHuddle=()=>{
  if(!state?.huddle)return
  const body=$('hBody')
  if(body&&modal.open&&body.dataset.project&&body.dataset.project!==(state.off?'off':signature())){
   if(!body.querySelector('details[open],input:focus,textarea:focus,select:focus')){
    const pos=modal.scrollTop;body.replaceChildren();if(state.off||body.dataset.project==='off')open();else{project(body);body.dataset.project=signature()}modal.scrollTop=pos
   }else if(!body.querySelector('.pendingChanges')){
    const notice=action(body,'진행 상황 업데이트 보기',()=>open());notice.className='pendingChanges';body.prepend(notice)
   }
  }

 }
})()
