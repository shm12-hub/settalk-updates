'use strict'
;(()=>{
 if(!isDesktopPC)return
 const nav=$('home').parentElement
 const apps=put(nav,'button','앱')
 apps.prepend(document.createRange().createContextualFragment(icon('board')))
 apps.id='apps720';apps.title=apps.dataset.tip='앱';apps.setAttribute('aria-label','앱')
 $('reportTab').before(apps)
 $("officeMenu").before($("people"))
 $("people").setAttribute("aria-label","직원 관리")
 const key='lastApp.'+(officeId||Number(devMode))
 let app='volunteer',month='',order=0
 try{const id=localStorage.getItem(key);if(['issue','content','volunteer'].includes(id))app=id}catch{}
 const run=async(fn,b)=>{
  if(b?.disabled)return
  if(b)b.disabled=true
  try{await fn()}catch(e){err(e)}finally{if(b)b.disabled=false}
 }
 const button=(p,label,fn,cls='option')=>{
  const b=put(p,'button',label,cls);b.type='button';b.onclick=()=>run(fn,b);return b
 }
 function csv(rows){
  const encode=s=>'"'+(/^[\s\uFEFF]*[=+@-]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
  return '\uFEFF'+rows.map(r=>r.map(encode).join(',')).join('\r\n')
 }
 const syncBoard=window.refresh
 async function open(target){
  if(['volunteer','content','issue'].includes(target)){app=target;month=''}
  window.leaveLive?.()
  show('앱','<div id="ledger720"></div>')
  await refresh()
 }
 async function refresh(){
  const root=$('ledger720'),request=++order,selected=app
  const api=d=>localAction('miniapps',{...d,app:selected})
  const v=await api({op:'list',month})
  if(!root?.isConnected||request!==order)return
  root.replaceChildren()
  const t=v.templates[app]
  window.lastMiniApp=t.title;window.refreshSummary?.()
  try{localStorage.setItem(key,app)}catch{}
  const tabs=put(root,'div','','ledgerBar')
  for(const [id,template] of Object.entries(v.templates))button(tabs,template.title,async()=>{app=id;month='';await refresh()},id===app?'primary':'option')
  const bar=put(root,'div','','ledgerBar')
  const date=put(bar,'input','');date.type='month';date.value=month;date.setAttribute('aria-label','조회 월')
  date.onchange=()=>{month=date.value;run(refresh)}
  button(bar,'전체 기간',()=>{month='';return refresh()})
  if(v.rev)button(bar,v.link?'업무 열기':'업무로 저장',async()=>{
   const link=v.link||(await api({op:'link',rev:v.rev})).link
   await syncBoard()
   if(!root.isConnected||request!==order)return
   if(!state.cards.some(c=>c.id===link?.card))return refresh()
   detail(link.card,()=>open(selected))
  })
  const evidence=new Set(v.evidence)
  const stats=put(root,'div','','ledgerBar ledgerStats')
  let focus=false
  const amount=v.stats.total+t.unit+(t.unit==='분'&&v.stats.total>=60?' ('+Math.floor(v.stats.total/60)+'시간'+(v.stats.total%60?' '+v.stats.total%60+'분':'')+')':'')
  const number=button(stats,t.states[0]+' 기준 · '+t.people+' '+v.stats.people+' · '+t.count+' '+v.stats.count+' · 합계 '+amount,()=>{
   focus=!focus;number.setAttribute('aria-pressed',String(focus));draw()
  })
  number.title='집계에 포함된 행만 보기'
  const query=put(stats,'input','');query.type='search';query.placeholder='표에서 찾기';query.oninput=draw
  const editor=put(root,'div','','ledgerEditor')
  const scroll=put(root,'div','','ledgerScroll')
  const table=put(scroll,'table','')
  function visibleRows(){
   return v.rows.filter(r=>(!focus||evidence.has(r.id))&&v.columns.map(i=>r.values[i]).join(' ').toLowerCase().includes(query.value.toLowerCase()))
  }
  function draw(){
   if(editor.querySelector('[data-export-confirm]'))editor.replaceChildren()
   table.replaceChildren()
   const tr=put(put(table,'thead',''),'tr','')
   for(const i of v.columns)put(tr,'th',t.headers[i])
   put(tr,'th','수정')
   const body=put(table,'tbody','')
   for(const r of visibleRows()){
    const line=put(body,'tr','')
    for(const i of v.columns)put(line,'td',r.values[i])
    button(put(line,'td',''),'편집',()=>edit(r))
   }
   if(!body.children.length)put(put(body,'tr',''),'td',v.rows.length?'검색 결과가 없습니다.':'등록된 자료가 없습니다.').colSpan=v.columns.length+1
  }
  draw()
  async function preview(data){
   const draft=await api({op:'preview',rev:v.rev,...data})
   if(!editor.isConnected)return
   editor.replaceChildren()
   put(editor,'strong','변경 미리보기 · '+draft.items.length+'건')
   put(editor,'pre',draft.items.map(x=>x.extras?'추가 항목 · '+(x.extras.join(', ')||'없음')+' (기존 값은 보관)':x.columns?x.columns.map(i=>t.headers[i]).join(' · '):[x.before?.join(' · '),x.after?.join(' · ')||'삭제'].filter(Boolean).join(' → ')).join('\n'))
   button(editor,'취소',()=>editor.replaceChildren())
   button(editor,'확정',async()=>{
    const saved=await api({op:'commit',id:draft.id})
    if(saved.pending)err(Error('저장 완료 · 기록 연결은 자동으로 다시 시도합니다.'))
    if(editor.isConnected)await refresh()
   },'primary')
  }
  function edit(row){
   editor.replaceChildren()
   const fields=put(editor,'div','','ledgerBar')
   const inputs=t.headers.map((title,i)=>{
    const el=put(put(fields,'label',title),i===5?'select':'input')
    if(i===5)for(const x of t.states)el.add(new Option(x,x))
    else el.type=['text','text','date','time','number'][i]||'text'
    if(row)el.value=row.values[i]
    return el
   })
   inputs[0].focus()
   button(editor,'미리보기',()=>preview({row:row?.id,values:inputs.map(x=>x.value)}),'primary')
   if(row)button(editor,'삭제',()=>preview({row:row.id,remove:true}))
   button(editor,'닫기',()=>editor.replaceChildren())
  }
  button(bar,'＋ 등록',()=>edit(),'primary')
  button(bar,'표 가져오기',()=>{
   editor.replaceChildren()
   put(editor,'p','아래 순서대로 엑셀에서 복사한 표를 붙여넣거나 CSV 파일을 선택하세요. 같은 이름은 서로 다른 ID로 구분하세요. 중복 안내의 행 번호는 제목 행과 빈 행을 제외한 데이터 기준입니다.')
   put(editor,'strong',t.headers.join(' · '))
   const area=put(editor,'textarea');area.rows=4;area.placeholder='날짜 YYYY-MM-DD · 시각 HH:MM · 상태 '+t.states.join('/')
   const file=put(editor,'input');file.type='file';file.accept='.csv,.tsv'
   file.onchange=()=>run(async()=>{
    if(!file.files[0])return
    if(file.files[0].size>300000)throw Error('300KB 이하 파일을 사용하세요.')
    const bytes=await file.files[0].arrayBuffer()
    try{area.value=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch{area.value=new TextDecoder('euc-kr',{fatal:true}).decode(bytes)}
   })
   button(editor,'미리보기',()=>preview({raw:area.value}),'primary')
  })
  function download(columns,rows){
   const pick=values=>columns.map(i=>values[i])
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([csv([pick(t.headers),...rows.map(r=>pick(r.values))])],{type:'text/csv'}))
   a.download=t.title+'-'+(month||'전체')+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  button(bar,'표시된 '+v.columns.length+'열 CSV',()=>download(v.columns,visibleRows()))
  button(bar,'대장 백업·복원',()=>{
   editor.replaceChildren()
   put(editor,'strong',state.title+' · 관리대장 3종 전체')
   put(editor,'p','숨긴 열, 삭제·변경 이력, 전달 대기와 수신 기록, 연결 카드가 포함됩니다. CSV는 표 공유용입니다. 비밀번호를 잊으면 복원할 수 없습니다.')
   const fields=put(editor,'div','','ledgerBar')
   const password=put(fields,'input')
   password.type='password';password.autocomplete='new-password';password.maxLength=128
   password.placeholder='백업 비밀번호 10자 이상'
   const send=(op,data={})=>localAction('ledger-backup',{op,password:password.value,...data})
   const message=put(editor,'div')
   button(fields,'전체 백업 저장',async()=>{
    const result=await send('backup')
    if(!fields.isConnected)return
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([result.file],{type:'application/octet-stream'}))
    a.download='SetTalk-'+new Date().toISOString().slice(0,10)+'.stledger'
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    password.value='';message.textContent='백업 다운로드 요청 · '+result.rows+'행 · 연결 카드 '+result.cards+'개'
   })
   const file=put(fields,'input');file.type='file';file.accept='.stledger';file.hidden=true
   button(fields,'백업 파일 열기',()=>{file.value='';file.click()})
   password.oninput=()=>message.replaceChildren()
   file.onchange=()=>run(async()=>{
    message.replaceChildren()
    const selected=file.files[0]
    if(!selected)return
    if(selected.size>33600000)throw Error('백업 파일 크기를 확인하세요.')
    const contents=await selected.text()
    const v=await send('inspect',{file:contents})
    if(!fields.isConnected||file.files[0]!==selected)return
    if(v.duplicate){message.textContent='이미 복원한 백업입니다.';password.value='';return}
    put(message,'p',v.rows+'행 · 변경 '+v.events+'건 · 전달 대기 '+v.pending+'건 · 연결 카드 '+v.cards+'개. 현재 사무실의 빈 대장에 복원합니다.')
    button(message,'취소',()=>editor.replaceChildren())
    button(message,'복원 확정',async()=>{
     const result=await send('restore',{file:contents,confirmation:v.confirmation})
     password.value=''
     await syncBoard()
     if(!fields.isConnected)return
     month=''
     await refresh()
     if(root.isConnected)put(root,'p',result.duplicate?'이미 복원한 백업입니다.':'관리대장 복원 완료')
    },'primary')
   })
  })
  button(bar,'열·복원',()=>{
   editor.replaceChildren()
   const fields=put(editor,'div','','ledgerBar')
   const boxes=t.headers.map((title,i)=>{
    const input=put(put(fields,'label',title),'input');input.type='checkbox';input.checked=v.columns.includes(i);return input
   })
   button(fields,'표시할 열 확인',()=>preview({columns:boxes.flatMap((x,i)=>x.checked?[i]:[])}))
   const hidden=t.headers.filter((_,i)=>!v.columns.includes(i))
   if(hidden.length)button(editor,'숨긴 열 포함 전체 '+t.headers.length+'열 CSV',()=>{
    editor.replaceChildren()
    const rows=visibleRows()
    put(editor,'p',rows.length+'행에 숨긴 항목도 포함됩니다. 검색 결과와 다음 항목을 확인하세요. '+hidden.join(' · '))
    button(editor,'취소',()=>editor.replaceChildren())
    const confirmExport=button(editor,'전체 '+t.headers.length+'열 내보내기',()=>{
     download(t.headers.map((_,i)=>i),rows)
     editor.replaceChildren()
    })
    confirmExport.dataset.exportConfirm='yes'
   })
   const extra=put(editor,'input')
   extra.placeholder='추가할 항목 이름';extra.maxLength=20
   button(editor,'문자 열 추가',()=>preview({extras:[...v.extras,extra.value.trim()]}))
   for(const h of v.history)button(editor,h.rev+'차 변경 전 · '+(h.extras?'항목 구성 복원':h.columns?'열 복원':h.before.slice(0,3).join(' · ')),()=>preview(h.extras?{extras:h.extras}:h.columns?{columns:h.columns}:{restore:h.id,index:h.index}))
  })
  put(root,'small','이 PC의 현재 사무실에 저장됩니다. 숨긴 열도 편집 화면에는 표시됩니다. 합계는 선택 기간 전체 기준입니다. CSV는 화면에 보이는 행과 열만 저장합니다. 숨긴 열은 열·복원에서 포함할 수 있습니다. CSV에는 변경 이력과 카드 연결이 없습니다. 이전할 때는 대장 백업·복원을 사용하세요. 민감한 개인정보는 입력하지 마세요.')
 }
 window.openMiniApps=()=>run(open)
 apps.onclick=window.openMiniApps
 window.refreshSummary?.()
})()
