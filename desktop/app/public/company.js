(()=>{if(window.chrome?.webview)return;const desktop=false,host=new EventTarget(),send=()=>{},registered=a=>a.kind==='guest'&&!['codex','agy'].includes(a.provider),registeredName=a=>a.name,lower=v=>v.toLowerCase(),states={};
{
 $('companyBtn')?.remove()
 const styles=document.createElement('style')
 styles.textContent='#companyBtn{background:#e9f3ff;color:#1965ce;font-weight:700;padding:9px 12px;border-radius:12px;white-space:nowrap;margin:0 5px}#companyBtn.rest{background:#f2f4f6;color:#586478}.co9{display:grid;gap:12px;color:#22354c}.co9 .line9{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.co9 button{font-weight:650;background:#edf4ff;color:#195db8;padding:11px 13px;border-radius:12px;line-height:1.4}.co9 button.go9{background:#2176ef;color:white}.co9 button:disabled{opacity:.46}.co9 section{background:#f5f7fa;border-radius:16px;padding:14px;display:grid;gap:9px;min-width:0;position:static;height:auto}.co9 small,.co9 summary{font-size:13px;line-height:1.6;color:#536781;overflow-wrap:anywhere}.co9 summary{cursor:pointer;font-weight:700}.co9 pre{white-space:pre-wrap;overflow-wrap:anywhere;font:14px/1.65 inherit;font-family:inherit;max-height:340px;overflow:auto}.co9 label{margin:0;display:grid;gap:5px}.co9 .rank9{display:grid;grid-template-columns:minmax(72px,1fr) 1fr 1.2fr;gap:7px;align-items:center}.co9 .rank9 select{padding:8px 5px;min-width:0;font-size:13px}.co9 input,.co9 select{margin:0;width:100%;min-width:0}.co9 .thin9{border-top:1px solid #e4e9ef;padding-top:10px}.co9 textarea{min-height:110px}.co9 details[open] summary{margin-bottom:8px} #modal:has(.co9){width:min(548px,96vw)}'
 document.head.append(styles)
 const btn=put(document.querySelector('header'),'button','회사')
 btn.id='companyBtn';$('sound').before(btn)

 const worker=id=>team.find(a=>a.id===id)
 const person=id=>worker(id)?.name||'미배정'
 const google=a=>a.provider==='agy',gpt=a=>a.provider==='codex'
 const instant=a=>google(a)||gpt(a)
 const agents=()=>team.filter(a=>a.kind==='guest')
 const recommend=a=>google(a)&&a===(team.find(t=>google(t)&&/neon/.test(t.config?.model))||team.find(google))?'총괄이사':gpt(a)&&a===team.find(gpt)?'운영이사':registered(a)?'팀장':'직원'
 const owner=a=>org[a.id]||{rank:recommend(a),parent:'',guide:''}
 const children=id=>agents().filter(a=>owner(a).parent===id)
 const linkedFolder=()=>folder?'연결됨':'폴더 연결'
 let org={},folder='',off=false,started='',pilot=null,lock=false,page='',lastResult='',pausePilot=false
 const bridge=(...x)=>send('company',state.officeCode,...x)
 const encode=s=>btoa(unescape(encodeURIComponent(s)))
 const decode=s=>new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)))

 function init(){
  if(typeof state==='undefined'||!state?.officeCode||started===state.officeCode)return
  started=state.officeCode
  if(desktop)bridge('info')
  adopt()
 }
 const label=(el,t)=>put(el,'small',t)
 function action(el,t,fn,primary=false){
  const b=put(el,'button',t,primary?'go9':'');b.type='button'
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){err(e)}finally{b.disabled=false}}
  return b
 }
 function row(el){return put(el,'div','','line9')}
 function panel(el,t){const s=put(el,'section','');put(s,'strong',t);return s}
 function select(el,items,v,aria){
  const e=put(el,'select','');e.setAttribute('aria-label',aria)
  for(const [id,name] of items)e.add(new Option(name,id))
  if([...e.options].some(o=>o.value===v))e.value=v
  return e
 }
 function field(el,t,v='',max=100){
  const i=put(put(el,'label',t),'input','');i.value=v;i.maxLength=max;return i
 }
 function screen(t,id){
  page=id
  show(t,'<div id="companyBody" class="co9"></div>')
  const body=$('companyBody')
  if(id!=='home')action(row(body),'‹ 회사',home)
  return body
 }
 const current=id=>page===id&&modal.open&&$('companyBody')
 function home(){
  if(!started||!state)return
  const body=screen(state.title,'home')
  const duty=panel(body,(off?'새 업무 접수 중지됨':'새 업무 접수 중')+'   /   '+state.officeCode)
  const r=row(duty)
  action(r,off?'새 업무 접수 재개':'새 업무 접수 중지',()=>shift(off?'resume':'pause'),true)

  label(duty,'모든 기기에서 새 업무만 막는 설정입니다. 앱은 종료하지 않으며 외부 앱 확인 예약은 유지됩니다.')
  const orgPanel=panel(body,'조직 관리')
  const types=['총괄이사','운영이사','팀장','직원']
  label(orgPanel,types.map(t=>t+' '+agents().filter(a=>owner(a).rank===t).length+'명').join(' · '))
  const choices=row(orgPanel)
  if(agents().some(a=>owner(a).rank==='팀장'))action(choices,'저장된 팀으로 업무 분담',organization)

  if(!desktop)return
  const idle=agents().filter(a=>instant(a)&&!connected(a))
  if(!off&&idle.length){
   const pc=put(body,'details','');put(pc,'summary','다른 PC에서 직원 연결 가져오기')
   label(pc,'먼저 이 PC에서 같은 구독으로 로그인하세요. 이전 연결 키는 만료됩니다.')
   for(const a of idle)action(pc,a.name+' 연결 이전',async()=>{
    if(!['이 기기에서 실행 중','로그인 확인됨'].includes(states[a.provider]))throw Error('먼저 AI 부르기에서 구독 로그인을 확인하세요.')
    if(!await inlineCheck(a.name+'의 실행 기기를 이 PC로 바꿀까요?'))return
    const seat=await api('pair-pc',{id:a.id})
    send('hire',started,a.provider,a.id,seat.ticket,a.config.model,a.config.effort)
    modal.close()
   })
  }

  const drive=panel(body,'Google Drive · '+linkedFolder())
  label(drive,'데스크톱용 Drive로 사무실 설정과 결과물을 옮길 수 있어요.')
  action(drive,'자료실 관리',storage)
 }
 btn.onclick=home
 async function shift(op){
  if(op!=='resume'&&!await inlineCheck('전체 사무실에서 새 요청을 중단합니다. 진행 중인 답변이 중단될 수 있어요. 새 업무 접수를 중지할까요?'))return
  await call('shift',{off:op!=='resume'})

  home()
 }
 const currentApi=api
 api=async(op,d={})=>{
  if(off&&started&&['task','send','auto-task','model-chat','model-run'].includes(op))throw Error('회사 메뉴에서 먼저 출근하세요.')
  return currentApi(op,d)
 }
 function organization(){
  const body=screen('팀에 맡기기','org'),people=agents()
  const leads=people.filter(a=>owner(a).rank==='팀장')
  if(leads.length){
   const box=panel(body,'저장된 팀에 맡기기')
   const sel=select(box,leads.map(a=>[a.id,a.name+' 팀 · '+children(a.id).length+'명']),'','담당 팀')
   const goal=field(box,'요청 내용','',1500)
   action(box,'팀장에게 분담 요청',async()=>{
    const all=[worker(sel.value),...children(sel.value)]
    if(!goal.value.trim()||all.length<2||all.length>6)throw Error('요청과 팀장 포함 2~6명을 확인하세요.')
    if(!all.every(a=>connected(a)||registered(a)))throw Error('팀장과 담당자가 모두 접속하면 요청할 수 있어요.')
    await api('task',{teamOrder:true,text:goal.value+'\n'+all.map(a=>a.name+' · '+a.role).join('\n'),leader:sel.value,ids:all.map(a=>a.id)})
    modal.close();await refresh()
   })
  }
 }
 function storage(){
  const body=screen('Google Drive 자료실','storage')
  label(body,'Windows의 폴더를 사용해요. 동기화 완료 여부는 Google Drive에서 확인하세요.')
  if(!folder){
   action(body,'내 드라이브에 연결',()=>bridge('drive'),true)
   action(body,'직접 폴더 선택',()=>bridge('select'));return
  }
  const info=panel(body,'저장 위치');label(info,folder)
  const bar=row(info);action(bar,'폴더 열기',()=>bridge('open'));action(bar,'연결 해제',()=>bridge('disconnect'))
  const backup=panel(body,'기기 간 설정 이동')
  label(backup,'같은 사무실의 이름, 직급, 보고 관계, 업무 지침만 옮겨요. 인증 정보는 포함하지 않아요.')
  action(backup,'설정 백업',()=>exportFile('backup',JSON.stringify({format:1,room:started,people:agents().map(a=>({id:a.id,name:a.name,...owner(a)}))},null,2)),true)
  action(backup,'다른 PC 설정 불러오기',()=>bridge('import'))
  if(pilot)action(body,'현재 프로젝트 저장',()=>exportFile('report',report()))
  const docs=panel(body,'공유 자료실 문서')
  for(const n of state.notes)action(docs,n.project+' · '+n.text.slice(0,20),()=>exportFile('report',n.project+'\n\n'+n.text))
  if(!state.notes.length)label(docs,'저장된 문서가 없어요.')
  label(body,lastResult)
 }
 async function restore(data){
  const x=JSON.parse(data)
  if(x.room!==started||x.format!==1||!Array.isArray(x.people)||x.people.length>50)throw Error('이 사무실의 설정 파일을 선택하세요.')
  const next={},map=new Map(),used=new Set()
  for(const p of x.people){
   const a=worker(p.id)
   if(!a)continue
   if(next[p.id]||!['총괄이사','운영이사','팀장','직원'].includes(p.rank)||typeof p.name!=='string'||!/^[^\s@,!?，。|\p{C}]{1,10}$/u.test(p.name)||used.has(lower(p.name))||typeof p.guide!=='string'||p.guide.length>1500||typeof p.parent!=='string')throw Error('이름과 직급을 확인하세요.')
   if(p.name!==registeredName(a)){
    if(['전체','all','대표','나','기획','개발','비서','검토','chatgpt','gemini','codex','제미나이','챗지피티'].includes(lower(p.name))||team.some(t=>lower(registeredName(t))===lower(p.name)))throw Error('등록 이름과 겹치는 이름이에요.')
    map.set(p.id,p.name)
   }
   used.add(lower(p.name))
   next[p.id]={rank:p.rank,parent:p.parent,guide:p.guide}
  }
  for(const x of Object.values(next))if(x.parent&&!(x.rank==='직원'&&next[x.parent]?.rank==='팀장'||!x.rank.endsWith('이사')&&next[x.parent]?.rank.endsWith('이사')))x.parent=''
  if(!Object.keys(next).length||!await inlineCheck(Object.keys(next).length+'명의 직급, 이름과 업무 지침을 복원할까요?'))return
  await api('board',{action:'staff',leader:state.leader,people:team.map(a=>({id:a.id,name:map.get(a.id)||a.name,level:a.level,role:a.role}))})
  await call('org',{org:{...org,...next}});directory()
 }
 const exportFile=(kind,data)=>bridge('export',kind,encode(data))
 host.addEventListener('message',e=>{
  const [room,type,kind,value]=String(e.data).split('|')
  if(type!=='company'||room!==started)return
  try{
   const v=decode(value)
   if(kind==='shift'){
    if(state?.companyVersion&&state.off!==(v==='off')){bridge(state.off?'pause':'resume');return}
    off=v==='off';btn.textContent=off?'퇴근 중':'회사';btn.classList.toggle('rest',off)
    if(current('home'))home()
   }
   if(kind==='folder'){folder=v;if(current('storage'))storage()}
   if(kind==='saved'){lastResult='저장 완료 · '+v;if(current('storage'))storage();else if(current('project'))project()}
   if(kind==='restore'&&current('storage'))restore(v).catch(err)
   if(kind==='error')err(Error(v))
  }catch(ex){err(ex)}
 })

 const stageNames=['조사 카드','네이버 블로그','구글 블로그','인스타 카드뉴스','통합 검수','총괄 보고']
 const partners=['쿠팡 파트너스','토스쇼핑','네이버 쇼핑 커넥트']
 const call=async(op,d={})=>{await api('company',{op,...d});await refresh();adopt()}
 const activePilot=()=>pilot&&!pilot.archived
 function progress(){
  if(!activePilot())return '새 프로젝트'
  if(pilot.posted)return '게시 완료 · 총 '+Math.ceil((pilot.posted-pilot.started)/60000)+'분'
  if(pilot.approved)return '대표 승인 완료 · 게시 대기'
  const done=pilot.steps.filter(t=>t.status==='완료').length
  return done===6?'대표 결재 대기':done+' / 6 완료'
 }
 const report=(p=pilot)=>[p.title,new Date(p.started).toLocaleString(),...p.steps.map(t=>t.name+' · '+person(t.id)+'\n'+(t.output||t.status)),...p.urls.map((v,i)=>v?partners[i]+' '+v:'').filter(Boolean)].join('\n\n')
 function summary(body,p){
  for(const [i,t] of p.steps.entries()){
   const detail=put(body,'details','','thin9')
   put(detail,'summary',t.name+' · '+person(t.id)+' · '+t.status)
   if(t.output)put(detail,'pre',t.output)
   if(p.archived||p.approved)continue
   const who=select(detail,agents().map(a=>[a.id,a.name]),t.id,'담당자 변경')
   const line=row(detail)
   action(line,'다시 요청',async()=>{
    if(!await inlineCheck('이 단계와 후속 결과를 다시 작성할까요?'))return
    await call('retry',{id:p.id,index:i,person:who.value});project()
   })
   action(line,'직접 수정',()=>{
    const edit=put(detail,'textarea','');edit.value=t.text;edit.maxLength=5000
    action(detail,'수정 후 후속 작업 다시 시작',async()=>{
     if(!await inlineCheck('수정한 자료를 기준으로 후속 결과를 다시 만들까요?'))return
     await call('edit',{id:p.id,index:i,text:edit.value,person:who.value});project()
    })
   })
  }
 }
 window.openRevenue=()=>{init();adopt();project()}
 function project(){
  const b=screen('수익 프로젝트','project')
  if(activePilot()){
   const p=pilot,box=panel(b,p.title)
   label(box,progress()+' · '+new Date(p.started).toLocaleString())
   summary(box,p)
   for(const [i,v] of p.urls.entries())if(v)label(box,partners[i]+' · '+v)
   if(!p.approved&&p.steps.every(t=>t.status==='완료')){
    label(b,'출처와 가격 기준일, 실제 링크, 광고·AI 표시를 직접 확인하세요. 승인은 게시하지 않아요.')
    action(b,'대표 승인',async()=>{await call('approve',{id:p.id});project()},true)
   }
   const records=p.approved&&publicationRecords(b,p,async d=>{await call('channel-record',d);project()})
   if(p.approved&&!p.posted)action(b,'3채널 게시 완료 기록',async()=>{if(await inlineCheck('3개 채널에 직접 게시하셨나요?')){await call('posted',{id:p.id,records});project()}},true)
   if(p.posted){
    const sales=panel(b,'수익 기록 · 원')
    const inputs=partners.map((v,i)=>{const f=field(sales,v,String(p.amounts?.[i]||0));f.type='number';f.min='0';return f})
    action(sales,'수익 저장',async()=>{await call('sales',{id:p.id,amounts:inputs.map(f=>Number(f.value))});project()})
    label(sales,'합계 '+(p.amounts||[]).reduce((a,b)=>a+b,0).toLocaleString()+'원')
    if(folder)action(sales,'수익 CSV 저장',()=>exportFile('sales','제휴사,수익(원)\n'+partners.map((v,i)=>v+','+(p.amounts?.[i]||0)).join('\n')))
   }
   const bar=row(b)
   action(bar,'진행 상태 갱신',async()=>{await refresh();adopt();project()})
   if(folder)action(bar,'Drive 저장',()=>exportFile(p.approved?'final':'report',report()))
   action(bar,p.posted?'보관하고 새로 시작':'프로젝트 중지',async()=>{
    if(!await inlineCheck('결과를 보관하고 프로젝트를 닫을까요?'))return
    await call('archive',{id:p.id,cancel:!p.posted});project()
   })
   label(b,lastResult)
  }else{
   const box=panel(b,'한 번 조사해 세 채널에 활용')
   const title=field(box,'소재','',60)
   title.placeholder='예) 20만 원대 무선청소기'
   const src=put(put(box,'label','조사 자료와 출처'),'textarea','');src.maxLength=650
   src.placeholder='사양, 확인한 날짜와 링크를 넣으면 초안에 반영해요.'
   const roster=agents()
   if(!roster.length){action(b,'AI 부르기',showSubscriptions);return}
   const hints=[/병민|피클|pickle|조사/i,/버드|bird/i,/제미나이|gemini|구글/i,/박춘수|muse|인스타/i]
   const ids=stageNames.map((title,i)=>{
    const best=i<4?roster.find(a=>i>0&&a.channel===[null,"네이버 블로그","구글 블로그","인스타그램"][i])||roster.find(a=>hints[i].test(a.name+' '+a.role))||roster.find(a=>a.level===[1,2,2,6][i]):roster.find(a=>owner(a).rank===(i===4?'운영이사':'총괄이사'))
    return select(put(box,'label',title),[['','담당자 선택'],...roster.map(a=>[a.id,a.name+' · '+a.role])],best?.id,title)
   })
   const links=put(b,'details','')
   put(links,'summary','제휴 링크 · 사용하는 곳만 입력')
   const urls=partners.map(v=>field(links,v,'',300))
   label(b,'담당자에게 순서대로 요청합니다. 이미지은 제작용 원고로 준비하며 직접 게시해야 해요. 최근 4건까지 보관합니다.')
   action(b,'조사부터 시작',async()=>{
    if(!title.value.trim()||ids.some(f=>!f.value))throw Error('소재와 6개 단계 담당자를 확인하세요.')
    await call('start',{title:title.value.trim(),source:src.value,urls:urls.map(f=>f.value.trim()),ids:ids.map(f=>f.value)})
    project()
   },true)
  }
  for(const p of state.reports||[]){
   const d=put(b,'details','');put(d,'summary','보관 · '+p.title);put(d,'pre',report(p))
  }
 }
 function adopt(){
  if(!state?.companyVersion)return
  $('room').style.filter=state.off?'brightness(.68) saturate(.6)':''
  const changed=JSON.stringify(pilot)!==JSON.stringify(state.pilot)
  pilot=state.pilot;org=state.org||{}
  if(off!==state.off){
   off=state.off
   if(desktop)bridge(off?'pause':'resume')
   btn.textContent=off?'퇴근 중':'회사';btn.classList.toggle('rest',off)
  }
  if(changed&&current('project')&&activePilot()&&!$('companyBody').querySelector('details[open],textarea:focus'))project()
 }
 setInterval(()=>{init();if(started&&state?.officeCode===started)adopt()},850)
 setTimeout(()=>{init();if(started)adopt()},50)
}

})()