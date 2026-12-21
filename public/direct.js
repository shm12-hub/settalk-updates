const directApps={
 9:['deepseek', 'deepseek-flash', 'https://platform.deepseek.com/api_keys', 'DeepSeek'],
 10:['groq', 'llama-3.3-70b-versatile', 'https://console.groq.com/keys', 'Groq'],
 11:['mistral', 'mistral-small-latest', 'https://console.mistral.ai/', 'Mistral'],
 12:['xai', 'grok-4.7', 'https://console.x.ai/', 'Grok'],
 8:['gpt','gpt-5-mini','https://platform.openai.com/api-keys','OpenAI'],
 1:['codex','gpt-5.3-codex','https://platform.openai.com/api-keys','Codex 모델'],
 5:['gemini','gemini-3.5-flash','https://aistudio.google.com/apikey','Gemini'],
 6:['claude','claude-sonnet-4-6','https://platform.claude.com/settings/keys','Claude']
}
const apiSeats=[]
const appList=[8,1,5,6,9,10,11,12]
const credentials=new Map()
let runningDirect=false
function addDirectActions(form){
 const row=document.createElement('div')
 row.className='directActions'
 row.innerHTML='<button type="button" id="useApi">API 선택 · 이번 업무만</button>'
 const options=document.createElement('details')
 options.className='deliveryOptions'
 options.innerHTML='<summary>API 사용 설정</summary>'
 options.append(row)
 $('brief').after(options)
 if(state.autoMinutes){
  const panel=document.createElement('div')
  panel.className='scheduledWork'
  panel.innerHTML='<button type="button" class="primary full" id="autoWork">'+serviceImage(8)+'ChatGPT에 자동으로 맡기기</button><p>PC 없이 약 '+state.autoMinutes+'분마다 확인해요. 결과는 업무 기록에 저장돼요. 별도 API 사용 없음</p>'
  $('brief').after(panel)
  $('autoWork').onclick=async e=>{
   const text=$('brief').value.trim(),button=e.currentTarget
   if(!text){$('brief').focus();return err(Error('업무를 입력해 주세요.'))}
   button.disabled=true
   try{
    await api('auto-task',{text})
    draftRequest='';await refresh();taskView()
   }catch(error){button.disabled=false;err(error)}
  }
 }else options.open=true
 $('useApi').onclick=selectDirect
}
function selectDirect(){
 show('API 선택','<p>실행 전에 모델과 요청을 확인합니다. 구독과 별도 요금이 발생할 수 있어요.</p><div id="routes"></div><button id="goBack" class="full">업무로 돌아가기</button>')
 for(const i of appList){
  const b=put($('routes'),'button','','option')
  b.dataset.app=i
  b.innerHTML=serviceImage(i)+'<span>'+directApps[i][3]+' API<small>'+esc(credentials.get(i)?.model||'키 연결하기')+'</small></span>'
  b.onclick=()=>apiPanel(i)
 }
 $('goBack').onclick=()=>taskForm()
}
function chooseApp(i){
 if(i>=6&&i!==8)return apiPanel(i)
 const s=services[i]
 show(s[0],'<div class="serviceRow"><div>'+serviceInfo(i)+'</div></div><div id="otherRoutes"></div><button class="full" id="apiApp">'+directApps[i][3]+' API · '+(credentials.has(i)?'연결 관리':'선택 연결')+'</button>')
 $('apiApp').onclick=()=>apiPanel(i)
 if([1,5,8].includes(i))put($('otherRoutes'),'button','내 구독 연결하기','primary full').onclick=showSubscriptions
 if(i===8&&state.autoMinutes)put($('otherRoutes'),'button','예약 확인형 · 업무 맡기기','full').onclick=()=>taskForm()
}
function directBrief(){
 const field=$('directBrief')
 field.value=draftRequest
 field.oninput=()=>draftRequest=field.value
 return field
}
async function modelRequest(i,auth,text,list=false){
 const res=await fetch('/api/model-'+(list?'list':text?'run':'check'),{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','X-SetTalk-Action':'explicit'},body:JSON.stringify({...auth,provider:directApps[i][0],text,confirm:text?'one-request':undefined})})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'요청을 확인할 수 없어요.')
 return data
}
function forget(i){
 credentials.delete(i);if(engineChoice==='api-'+i)engineChoice='team'
 const idx=apiSeats.findIndex(a=>a.app===i)
 if(idx>=0)apiSeats.splice(idx,1)
 render()
}
function apiPanel(i){
 const [provider,model,url,label]=directApps[i],saved=credentials.get(i)
 if(runningDirect||processing)return err(Error('API 응답을 기다리고 있어요.'))
 if(!saved){
  show(label+' API','<p>키는 이 탭에만 보관하고 셋톡 서버를 거쳐 제공사로 보냅니다. API 요금은 별도예요.</p><label>API 키<input type="password" id="providerKey" autocomplete="off" maxlength="512"></label><a class="keyLink" href="'+url+'" target="_blank" rel="noopener noreferrer">제공사에서 키 관리 ↗</a><button type="button" id="fetchModels" class="full">계정 모델 불러오기</button><select id="accountModels" aria-label="계정 모델" hidden style="width:100%;min-width:0"></select><label>모델 ID<input id="providerModel" maxlength="80"></label><button id="verifyApi" class="primary full">모델 조회로 연결 확인</button><p>업무 내용은 보내지 않아요.</p><button id="backSub" class="full">채팅 연결 선택</button>')
  $('providerModel').value=model
  $('backSub').onclick=engineMenu
  modal.oncancel=()=>{$('providerKey').value=''}
  const input=$('providerKey'),verify=$('verifyApi')
  const load=$('fetchModels'),options=$('accountModels')
  input.oninput=()=>{options.hidden=true}
  options.onchange=()=>{if(options.value)$('providerModel').value=options.value}
  load.onclick=async()=>{
   const key=input.value.trim()
   if(!key)return err(Error('먼저 API 키를 입력하세요.'))
   load.disabled=true;options.hidden=true
   try{
    const {models}=await modelRequest(i,{key},undefined,true)
    if(!load.isConnected||!modal.open||input.value.trim()!==key)return
    options.replaceChildren(new Option('모델 선택 · '+models.length+'개',''),...models.map(id=>new Option(id,id)))
    options.hidden=false
   }catch(e){if(load.isConnected&&modal.open)err(e)}
   finally{load.disabled=false}
  }
  $('close').onclick=()=>{input.value='';modal.close()}
  verify.onclick=async()=>{
   const auth={key:input.value.trim(),model:$('providerModel').value.trim()}
   if(!auth.key||!auth.model)return err(Error('키와 모델을 입력해 주세요.'))
   input.value='';verify.disabled=true
   try{
    await modelRequest(i,auth)
    if(!modal.open||!verify.isConnected)return
    credentials.set(i,auth)
    apiSeats.push({app:i,id:'api-'+provider,name:label+' API',role:auth.model,pic:services[i][2],level:[1,6].includes(i)?2:1,kind:'direct'})
    render();apiPanel(i)
   }catch(error){if(verify.isConnected)err(error)}finally{verify.disabled=false}
  }
  return
 }
 show(label+' API','<p class="apiBadge">모델 조회 확인 · '+esc(saved.model)+'</p><label>이번 업무<textarea id="directBrief" maxlength="3000" rows="4"></textarea></label><p>위 내용만 전송합니다. 최대 출력 4,096토큰이며 답변은 업무 기록에 저장돼요. 앱 구독과 별도로 과금될 수 있어요. 파일과 PC에 접근하지 않습니다.</p><label class="optCharge"><input type="checkbox" id="allowCharge">이번 업무 1회에 한해 API 사용에 동의합니다.</label><button class="primary full" id="runPaid" disabled>API로 한 번 실행</button><button class="full" id="useSubscription">이 모델로 팀 채팅</button><button class="full" id="disconnect">이 탭에서 연결 해제</button>')
 const field=directBrief(),run=$('runPaid'),allow=$('allowCharge')
 $('disconnect').onclick=()=>{forget(i);chooseApp(i)}
 $('useSubscription').onclick=()=>{engineChoice='api-'+i;openChat();promptTag('기획')}
 allow.onchange=()=>run.disabled=!allow.checked
 field.addEventListener('input',()=>{allow.checked=false;run.disabled=true})
 run.onclick=async()=>{
  const text=field.value.trim()
  if(!text)return field.focus()
  if(!allow.checked||runningDirect||credentials.get(i)!==saved)return
  if(state.job?.running)return err(Error('진행 중인 업무를 먼저 끝내 주세요.'))
  runningDirect=true;run.disabled=true;allow.checked=false
  const seat=apiSeats.find(a=>a.app===i)
  seat.busy=true;layout='';render()
  show('API 실행 중','<p>'+esc(saved.model)+' 응답을 기다리고 있어요. 자동 재시도는 하지 않습니다.</p>',true)
  try{
   const result=await modelRequest(i,saved,text)
   draftRequest=''
   await refresh()
   if(result.unsaved)show('기록 저장 실패 · 답변을 복사하세요','<div id="finalText">'+esc(result.result)+'</div>')
   else if(state.job?.id===result.id){taskView();showResult(state.job)}
   else showResult({id:result.id,goal:text,result:result.result})
  }catch(error){
   forget(i)
   show('API 요청 확인','<p>'+esc(error.message)+'</p><p>다시 실행하기 전에 제공사 사용 내역을 확인하세요.</p><button class="full" id="recoverWork">업무로 돌아가기</button>')
   $('recoverWork').onclick=()=>taskForm()
  }finally{runningDirect=false;seat.busy=false;layout='';render()}
 }
}
