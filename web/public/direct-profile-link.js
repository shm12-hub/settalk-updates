const info=document.getElementById('info'),button=document.getElementById('connect')
const parts=new URLSearchParams(location.hash.slice(1)),origin=parts.get('origin'),secret=parts.get('key')
history.replaceState(null,'',location.pathname)
async function post(op,data={}){
 const response=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-SetTalk-Action':'direct-profile'},body:JSON.stringify(data),cache:'no-store'})
 const value=await response.json();if(!response.ok)throw Error(value.error||'대표 계정으로 로그인하세요.');return value
}
if(!origin||!secret)info.textContent='PC 셋톡 설정에서 에이전트 사진 직접 받기를 눌러 주세요.'
else post('state').then(s=>{if(s.me!=='me')throw Error('대표 계정으로 로그인하세요.');info.textContent=s.title+' · '+s.officeCode;button.disabled=false}).catch(e=>info.textContent=e.message)
button.onclick=async()=>{
 button.disabled=true
 try{const r=await post('profile-direct-link',{origin,secret});info.textContent=r.names.join(', ')+' · PC에 연결했어요. 에이전트는 기존 초대 링크를 새로고침하면 됩니다.';button.textContent='PC 연결 완료'}
 catch(e){info.textContent=e.message;button.disabled=false}
}
