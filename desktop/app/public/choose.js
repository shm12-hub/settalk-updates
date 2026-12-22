;(()=>{
 const key=/^#local=([a-f0-9]{64})$/.exec(location.hash)
 if(key){sessionStorage.personal=key[1];history.replaceState(null,'',location.pathname)}
 const box=document.getElementById('choices'),note=document.getElementById('status')
 function item(label,action){
  const button=document.createElement('button')
  button.textContent=label;button.onclick=action;box.append(button)
 }
 async function load(){
  box.replaceChildren()
  try{
   const res=await fetch('/local/offices',{method:'POST',headers:{'X-Office':sessionStorage.personal||''},redirect:'error',signal:AbortSignal.timeout(8000)})
   if(!res.ok)throw Error()
   const {titles}=await res.json()
   note.textContent=''
   for(const i of [0,1])item(titles[i]||['수익 사무실','개발 사무실'][i],()=>location.replace('/office.html'+(i?'?space=development':'')))
  }catch{
   note.textContent='사무실을 불러오지 못했어요. 셋톡 바로가기로 다시 열어 주세요.'
   item('다시 시도',load)
  }
 }
 load()
})()
