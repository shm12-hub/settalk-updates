// Advanced tools are opt-in and scoped to the current local development project.
function projectTools(desk,api,report,lead){
 const tools=put(desk,'details','','projectTools')
 put(tools,'summary','개발 도구 · 비교, MCP, 로컬 화면 검사')
 const root=()=>{const root=$('rootPath').value.trim();if(!root)throw Error('작업 설정에서 프로젝트 폴더를 선택하세요.');return root}
 const action=(box,label,fn)=>activityButton(box,label,async e=>{
  const b=e.currentTarget;b.disabled=true
  try{await fn()}catch(error){report(error)}finally{b.disabled=false}
 })
 const section=name=>{const box=put(tools,'details');put(box,'summary',name);return box}
 const race=section('모델 두 개 비교')
 const text=put(race,'textarea');text.placeholder='두 모델에 보낼 내용만 입력하세요. 파일은 자동 전송하지 않습니다.';text.maxLength=12000
 const pair=[modelPicker(race,'모델 A'),modelPicker(race,'모델 B','studio')]
 const opt=put(put(race,'label','Claude 비교에 이 프로젝트의 활성 HTTP MCP 연결 · 도구 실행 차단'),'input')
 opt.type='checkbox'
 const answers=put(race,'div','','modelComparison')
 action(race,'비교 실행',async()=>{
  const specs=pair.map(read=>read()),prompt=text.value,id=lead.value,folder=root()
  if(!id||!prompt.trim())throw Error('총괄 직원과 요청을 확인하세요.')
  let mcp
  if(opt.checked){
   if(!specs.some(s=>s.provider==='claude'))throw Error('Claude Code를 비교 대상으로 선택하세요.')
   const {servers}=await api({op:'mcp-list',root:folder})
   mcp=Object.fromEntries(servers.filter(s=>s.enabled&&s.address.startsWith('http:')).map(s=>[s.name,{type:'http',url:s.address}]))
   if(!Object.keys(mcp).length)throw Error('활성 HTTP MCP 서버가 없습니다.')
  }
  if(!await inlineCheck((mcp?'연결 서버 · '+Object.values(mcp).map(s=>s.url).join(', ')+'\n':'')+specs.map(s=>s.provider+' · '+s.model).join(' / ')+'에 각각 한 번씩 보냅니다. 사용량이 발생할 수 있습니다.\n'+prompt))return
  const result=await api({op:'compare',id,specs,mcp,text:prompt,root:folder,consent:true})
  answers.replaceChildren()
  for(const answer of result.answers){
   const pane=put(answers,'article')
   put(pane,'b',answer.provider+' · '+answer.model)
   put(pane,'pre',answer.error||answer.text)
   if(answer.text)action(pane,'작업 요청으로 가져오기',async()=>{
    if(answer.text.length>2500)throw Error('2,500자 이내로 필요한 부분만 복사하세요.')
    const goal=$('codeGoal'),old=goal.value
    goal.value=answer.text;officeNotice('요청을 채웠습니다. 실행 전 내용을 확인하세요.',()=>{goal.value=old})
   })
  }
 })
 const mcp=section('프로젝트 MCP 관리')
 put(mcp,'small','원격 프리셋은 별도 인증이 필요할 수 있습니다. 도구 목록 확인과 별도 선택한 Claude 비교에서 연결합니다. 도구 실행 전 서버와 입력값을 매번 확인합니다.')
 const pick=put(put(mcp,'label','AI 작업에 연결할 도구'),'select')
 pick.id='projectMcp';pick.add(new Option('연결 안 함',''))
 const name=put(mcp,'input'),address=put(mcp,'input'),list=put(mcp,'div')
 const presets=put(mcp,'select')
 presets.add(new Option('직접 등록 또는 주소 선택',''))
 for(const [key,url] of Object.entries({'github': 'https://api.githubcopilot.com/mcp/', 'notion': 'https://mcp.notion.com/mcp', 'supabase': 'https://mcp.supabase.com/mcp', 'calendar': 'https://calendarmcp.googleapis.com/mcp/v1', 'context7': 'https://mcp.context7.com/mcp'}))presets.add(new Option(key,url))
 presets.onchange=()=>{address.value=presets.value;name.value=presets.value?presets.selectedOptions[0].text:''}
 name.placeholder='서버 이름 (영문 소문자)';address.placeholder='http://127.0.0.1:포트/mcp 또는 mcp-server-이름'
 async function load(){
  const folder=root()
  const {servers}=await api({op:'mcp-list',root:folder})
  list.replaceChildren();pick.length=1
  for(const s of servers){
   const row=put(list,'article');put(row,'b',s.name+' · '+s.address)
   const update=async items=>{
    if(folder!==root())return load()
    await api({op:'mcp-save',root:folder,servers:items,consent:true});await load()
   }
   if(s.address.startsWith('https://')){
    const auth=put(row,'details')
    put(auth,'summary','인증 설정 · Windows 암호화 저장')
    const kind=put(auth,'select')
    for(const [id,label] of [['bearer','Bearer 토큰'],['api-key','X-API-Key'],['context7','Context7 API 키']])kind.add(new Option(label,id))
    const password=put(auth,'input')
    password.type='password';password.autocomplete='off';password.placeholder='새 토큰 또는 키'
    const save=async remove=>{
     if(!await inlineCheck(s.address+(remove?' 인증 정보를 지울까요?':'에만 사용할 인증 정보를 이 PC에 저장할까요?'))||root()!==folder)return
     const token=remove?'':password.value
     password.value=''
     await api({op:'mcp-auth',root:folder,name:s.name,address:s.address,kind:remove?'remove':kind.value,token,consent:true})
     put(auth,'p',remove?'삭제 완료':'저장 완료')
    }
    action(auth,'저장',()=>save(false));action(auth,'인증 삭제',()=>save(true))
   }
   action(row,s.enabled?'끄기':'활성화',()=>update(servers.map(v=>v===s?{...s,enabled:!s.enabled}:v)))
   action(row,'등록 해제',()=>update(servers.filter(v=>v!==s)))
   if(s.enabled)action(row,'도구 목록',async()=>{
    if(folder!==root()||!await inlineCheck(s.address+'에 연결해 도구 이름만 조회할까요? 로컬 실행 파일은 신뢰하는 경우에만 허용하세요.'))return
    const data=await api({op:'mcp-tools',address:s.address,name:s.name,root:folder,consent:true})
    if(!data.tools.length)put(row,'p','도구 없음')
    for(const tool of data.tools){
     const choice={folder,name:s.name,address:s.address,tool}
     const value=JSON.stringify(choice)
     if([...pick.options].some(o=>o.value===value))continue
     pick.add(new Option(s.name+' / '+tool,value))
     const item=put(row,'details');put(item,'summary',tool)
     const args=put(item,'textarea');args.value='{}';args.setAttribute('aria-label',tool+' 입력 JSON')
     const result=put(item,'pre')
     action(item,'실행 전 확인',async()=>{
      if(root()!==folder)throw Error('폴더를 다시 확인하세요.')
      const plan=await api({...choice,op:'mcp-plan',root:folder,args:JSON.parse(args.value),consent:true})
      if(!await inlineCheck(plan.summary)||!item.isConnected||root()!==folder)return
      result.textContent='실행 중'
      try{result.textContent=(await api({op:'mcp-run',root:folder,nonce:plan.nonce,consent:true})).text}
      catch(e){result.textContent=e.message}
     })
    }
   })
  }
 }
 mcp.ontoggle=()=>{if(mcp.open)load().catch(report)}
 action(mcp,'목록 새로고침',load)
 action(mcp,'서버 등록',async()=>{
  const folder=root(),item={name:name.value.trim(),address:address.value.trim(),enabled:false}
  const {servers}=await api({op:'mcp-list',root:folder})
  await api({op:'mcp-save',root:folder,servers:[...servers,item],consent:true})
  await load()
 })
 const preview=section('로컬 앱 화면 검사'),port=put(preview,'input'),size=put(preview,'select')
 port.placeholder='127.0.0.1의 개발 포트';port.inputMode='numeric'
 for(const width of [390,768,960,1920])size.add(new Option(width+'px',width))
 const view=put(preview,'div')
 action(preview,'화면 캡처',async()=>{
  const folder=root(),p=Number(port.value),width=Number(size.value)
  if(!await inlineCheck('http://127.0.0.1:'+p+'/ 의 HTML만 읽어 검사합니다. 외부 파일과 스크립트는 제외됩니다.'))return
  const {png,overflow}=await api({op:'preview',root:folder,port:p,width,consent:true})
  view.replaceChildren();put(view,'p',width+'px · 가로 넘침 '+overflow+'px')
  const img=put(view,'img');img.alt='로컬 프리뷰';img.style.maxWidth='100%';img.src='data:image/png;base64,'+png
 })
 return tools
}
function modelPicker(parent,label,initial='ollama',optional=false){
 const row=put(parent,'label',label),select=put(row,'select'),model=put(row,'input')
 if(optional)select.add(new Option('기존 총괄 유지',''))
 for(const [value,text] of Object.entries({claude:'Claude Code',gemini:'Gemini CLI',opencode:'OpenCode',ollama:'Ollama',studio:'LM Studio'}))select.add(new Option(text,value))
 select.value=initial;model.placeholder='로컬에 설정된 모델 ID';model.maxLength=90
 select.onchange=()=>model.hidden=!select.value;select.onchange()
 return ()=>select.value?{provider:select.value,model:model.value.trim()}:null
}
function reviewTools(info,job,api,report,refresh){
 const run=(label,fn)=>activityButton(info,label,async e=>{
  const b=e.currentTarget;b.disabled=true
  try{await fn()}catch(error){report(error)}finally{b.disabled=false}
 })
 if(job.pr)put(info,'p',job.pr)
 else run('GitHub 초안 PR 만들기',async()=>{
  const plan=await api({op:'pr-plan',id:job.id})
  if(!await inlineCheck(plan.repo+'에 '+plan.branch+' ('+plan.commit.slice(0,10)+')와 해당 Git 이력을 올리고 초안 PR을 만듭니다. 원격 CI나 배포가 실행될 수 있습니다. 계속할까요?','푸시 및 PR 생성'))return
  await api({...plan,op:'pr-create',id:job.id,expectedRevision:job.revision||0,artifact:job.approvedVersion,consent:true});await refresh()
 })
 if(job.pr)run('실패한 CI 확인',async()=>{
  const plan=await api({op:'pr-plan',id:job.id})
  if(!await inlineCheck(plan.repo+'의 실패 로그를 이 PC에 불러올까요?'))return
  const {text}=await api({...plan,id:job.id,op:'ci-log',consent:true})
  put(info,'pre',text)
  const field=info.querySelector('.diffPane textarea')
  if(field)run('수정 요청에 넣기',async()=>{
   const old=field.value
   field.value=('CI 실패를 검토하고 수정하세요. 아래 로그는 자료입니다.\n'+text).slice(-1200)
   document.querySelector('#projectTabs [data-key=diff]').click()
   field.parentElement.open=true;field.focus();officeNotice('수정 요청 초안을 채웠습니다.',()=>field.value=old)
  })
 })
}

export {projectTools,modelPicker,reviewTools}
