;(()=>{
 const key=/^#local=([a-f0-9]{64})$/.exec(location.hash)
 if(key){sessionStorage.personal=key[1];history.replaceState(null,'',location.pathname)}
 const box=document.getElementById('choices'),note=document.getElementById('status')
 function item(label,action,index){
  const button=document.createElement('button')
  if(index===undefined)button.textContent=label
  else{
   const d=index?'M4 5h24v20H4zM10 30h12M16 26v4M13 11l-4 4 4 4M19 11l4 4-4 4':'M3 28h26M6 28V5h14v23M20 13h6v15M11 10h4M11 15h4M11 20h4'
   button.innerHTML='<svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><path d="'+d+'"/></svg>'
   try{if(localStorage.lastOffice===String(index))button.append(Object.assign(document.createElement('em'),{textContent:'최근 사용'}))}catch{}
   button.append(Object.assign(document.createElement('strong'),{textContent:label}),Object.assign(document.createElement('small'),{textContent:'입장하기'}))
  }
  button.onclick=action;box.append(button)
 }
 async function load(){
  box.replaceChildren()
  try{
   const res=await fetch('/local/offices',{method:'POST',headers:{'X-Office':sessionStorage.personal||''},redirect:'error',signal:AbortSignal.timeout(8000)})
   if(!res.ok)throw Error()
   const {titles}=await res.json()
   note.textContent=''
   for(const i of [0,1])item(titles[i]||['수익 사무실','개발 사무실'][i],()=>location.replace('/office.html'+(i?'?space=development':'')),i)
  }catch{
   note.textContent='사무실을 불러오지 못했어요. 셋톡 바로가기로 다시 열어 주세요.'
   item('다시 시도',load)
  }
 }
 load()
})()
