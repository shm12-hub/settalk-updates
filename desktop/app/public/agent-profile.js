function agentProfile(el,request){
 const box=el('myProfile'),file=el('photoFile'),pick=el('choosePhoto'),photo=el('myPhoto')
 const save=el('savePhoto'),undo=el('undoPhoto'),clear=el('clearPhoto'),note=el('photoNote')
 let current='',draft='',joined=false,busy=false,epoch=0
 function paint(message){
  const src=draft||current||'/favicon.svg'
  if(photo.getAttribute('src')!==src)photo.src=src
  pick.textContent=current||draft?'사진 변경':'사진 선택'
  pick.disabled=save.disabled=undo.disabled=clear.disabled=busy
  save.hidden=!joined||!draft
  undo.hidden=!draft
  clear.hidden=!joined||!current||!!draft
  if(!joined)el('enter').disabled=busy
  note.textContent=message||(draft?(joined?'사진 저장을 눌러 적용하세요.':'입장하면 사진이 함께 등록돼요.'):'선택 사항 · JPG, PNG, WebP · 5MB 이하')
 }
 async function choose(source){
  if(!source||busy||box.hidden)return
  busy=true;paint('사진 준비 중…')
  let message
  try{draft=await preparePortrait(source)}catch{message='5MB 이하의 JPG, PNG, WebP 사진을 선택하세요.'}
  busy=false;paint(message)
 }
 pick.onclick=()=>file.click()
 file.onchange=()=>{const source=file.files[0];file.value='';return choose(source)}
 box.ondragover=e=>e.preventDefault()
 box.ondrop=e=>{e.preventDefault();choose(e.dataTransfer.files[0])}
 box.onpaste=e=>{const f=e.clipboardData?.files?.[0];if(f){e.preventDefault();choose(f)}}
 undo.onclick=()=>{draft='';paint()}
 async function commit(remove){
  if(busy||!joined||(!remove&&!draft))return
  if(remove&&!await inlineCheck('내 프로필 사진을 삭제할까요?'))return
  busy=true;paint('저장 중…')
  let message
  try{
   await request('portrait',remove?{remove:true}:{portrait:draft})
   current=remove?'':draft;draft='';epoch++
   message=remove?'사진을 삭제했어요.':'사진을 저장했어요.'
  }catch(e){message=e.message}
  busy=false;paint(message)
 }
 save.onclick=()=>commit(false)
 clear.onclick=()=>commit(true)
 return {
  invite(){box.hidden=false;paint()},
  entry(){if(busy)throw Error('사진 준비 중입니다.');return draft?{portrait:draft}:{}},
  entered(){joined=true;current=draft;draft='';paint()},
  version:()=>epoch,
  sync(s,version){
   box.hidden=!['browser','dot'].includes(s.provider)
   if(box.hidden||busy||version!==epoch)return
   joined=true
   el('profileName').textContent=s.name+' · 내 프로필'
   current=s.portrait||''
   paint()
  }
 }
}
