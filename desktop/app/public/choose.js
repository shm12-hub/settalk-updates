;(async()=>{
 const launch=/^#launch=([a-f0-9]{64})$/.exec(location.hash)
 if(launch){
  history.replaceState(null,'',location.pathname)
  sessionStorage.removeItem('personal')
  try{await fetch('/auth/exchange',{method:'POST',headers:{'x-launch':launch[1]},redirect:'error',signal:AbortSignal.timeout(10000)}).then(async r=>{
   if(!r.ok)throw Error()
   sessionStorage.personal=(await r.json()).session
  })}catch{document.getElementById('status').textContent='연결 시간이 지났습니다. 셋톡을 다시 열어 주세요.';return}
 }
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
   const {titles,offices=[]}=await res.json()
   note.textContent=''
   for(const i of [0,1])item(titles[i]||['수익 사무실','개발 사무실'][i],()=>location.replace('/office.html'+(i?'?space=development':'')),i)
   const go=id=>location.replace('/office.html?space=development&office='+id)
   for(const office of offices)item(office.title,()=>go(office.id),office.id)
   item('＋ 사무실 추가',()=>{
    const form=document.createElement('form')
    form.innerHTML='<label>새 사무실 이름<input required maxlength="20" placeholder="예) 앱 개발실"></label><p>개발 사무실 구성으로 시작해요. 직원, 업무와 대화는 따로 저장해요.</p><button>만들고 입장</button><button type="button">취소</button>'
    box.replaceChildren(form)
    const input=form.querySelector('input')
    input.focus()
    form.lastChild.onclick=load
    form.onsubmit=async e=>{
     e.preventDefault()
     if(!input.value.trim())return input.focus()
     const buttons=form.querySelectorAll('button')
     buttons.forEach(b=>b.disabled=true)
     try{
      const r=await fetch('/local/add-office',{method:'POST',headers:{'X-Office':sessionStorage.personal||'','Content-Type':'application/json'},body:JSON.stringify({name:input.value})})
      const result=await r.json()
      if(!r.ok)throw Error(result.error||'사무실을 만들 수 없어요.')
      go(result.id)
     }catch(err){note.textContent=err.message;buttons.forEach(b=>b.disabled=false)}
    }
   })
   box.lastChild.className='newOffice'
   if(location.hash==='#add'){history.replaceState(null,'',location.pathname);box.lastChild.click()}
  }catch{
   note.textContent='사무실을 불러오지 못했어요. 셋톡 바로가기로 다시 열어 주세요.'
   item('다시 시도',load)
  }
 }
 load()
})()
