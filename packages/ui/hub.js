const $=key=>document.getElementById(key),modal=$('hubMain')
modal.open=true
let state,team=[],inflight
const connected=a=>state.now-a.last<=60000
function show(title,content){modal.innerHTML=content;$('error').textContent=''}
function err(e){$('error').textContent=e.message}
async function api(op,data){
 const response=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data||{})})
 const dataOut=await response.json()
 if(!response.ok){
  if(dataOut.error==='로그인이 필요합니다.'){
   $('hubStatus').replaceChildren()
   put($('hubStatus'),'a','기존 ChatGPT 계정으로 로그인').href='/signin-with-chatgpt?return_to=%2Fhub.html'
   modal.replaceChildren();state=null;team=[]
  }
  throw Error(dataOut.error||'사무실을 확인할 수 없어요.')
 }
 return dataOut
}
async function refresh(){
 if(inflight){await inflight;return refresh()}
 inflight=(async()=>{
  const result=await api('state',{rev:state?.rev,officeCode:state?.officeCode})
  if(state&&result.officeCode&&state.officeCode!==result.officeCode){location.reload();return}
  const first=!state
  if(result.unchanged)state.now=result.now
  else{state=result;team=state.team}
  $('hubStatus').textContent=state.title+' · '+(state.off?'퇴근 중':'접속 '+team.filter(connected).length+'명')
  if(first)window.openHuddle()
  else window.syncHuddle()
 })()
 try{await inflight}finally{inflight=null}
}
function poll(){if(!document.hidden&&!inflight)refresh().catch(e=>{if(state)$('hubStatus').textContent='연결 끊김 · 마지막 확인 정보 표시 중';else err(e)})}
window.addEventListener('pageshow',poll)
window.addEventListener('online',poll)
document.addEventListener('visibilitychange',poll)
setInterval(poll,5000)
