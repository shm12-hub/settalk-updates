function staffImage(a){
 const current=a.from?team.find(x=>x.id===a.from):a
 const member=current||a
 if(['browser','dot'].includes(member.provider)){
  if(typeof member.portrait==='string'&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(member.portrait))return member.portrait
  const name=(member.initialName||member.name||'').toLowerCase()
  if(member.provider==='dot'||/^(dot|닷|도트)/.test(name))return '/media/chatgpt.png'
  if(/^(muse|뮤즈)/.test(name))return '/media/muse.svg'
  if(/^(pickle|피클)/.test(name))return '/media/pickle.png'
  if(/^(gemini|제미나이)/.test(name))return '/media/gemini.svg'
 }
 return imgs[member.pic]||imgs[0]
}
function portraitPicker(parent,save){
 const input=document.createElement('input'),button=document.createElement('button')
 input.type='file';input.accept='image/jpeg,image/png,image/webp';input.hidden=true
 button.type='button';button.textContent='프로필 사진 등록';button.onclick=()=>input.click()
 parent.append(button,input)
 input.onchange=async()=>{
  const file=input.files[0];input.value=''
  if(!file)return
  button.disabled=true
  try{
   const portrait=await preparePortrait(file)
   await save(portrait);button.textContent='사진 변경'
  }catch(e){officeNotice(e.message||'사진을 등록하지 못했어요.')}finally{button.disabled=false}
 }
}

async function preparePortrait(file){
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880)throw Error('5MB 이하의 JPG·PNG·WebP 사진을 골라 주세요.')
   const image=await createImageBitmap(file)
   const c=document.createElement('canvas');c.width=c.height=96
   const g=c.getContext('2d'),n=Math.min(image.width,image.height)
   g.fillStyle='#fff';g.fillRect(0,0,96,96)
   g.drawImage(image,(image.width-n)/2,(image.height-n)/2,n,n,0,0,96,96);image.close()
   return c.toDataURL('image/jpeg',.78)
}
