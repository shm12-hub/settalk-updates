function staffWindow(owner,fromSettings=false){
 const previous=fromSettings?[...modal.childNodes]:null
 show('직원 브라우저','<section id="staffWindow"></section>')
 const root=$('staffWindow')
 const field=(title,tag)=>{const el=put(root,'label',title);return put(el,tag,'')}
 if(previous){
  const back=put(root,'button','← 자동화 설정으로')
  back.onclick=()=>modal.replaceChildren(...previous)
 }
 const staff=field('사무실 · '+state.title,'select')
 for(const a of team.filter(x=>x.kind==='guest'))staff.add(new Option(a.name+' · '+a.role,a.id))
 const cleanup=put(root,'button','퇴사 직원 브라우저 데이터 확인','option')
 cleanup.onclick=async()=>{
  try{
   const {count,token}=await localAction('staff-browser',{op:'orphans'})
   if(!count)return officeNotice('남아 있는 퇴사 직원 프로필이 없습니다.')
   if(!await inlineCheck('이 사무실에서 삭제한 직원 프로필 '+count+'개의 창을 닫고 로그인, 쿠키, 방문 기록을 지울까요? 저장하지 않은 입력도 사라집니다.'))return
   await localAction('staff-browser',{op:'cleanOrphans',token,confirm:true})
   officeNotice('퇴사 직원의 브라우저 데이터를 정리했습니다.')
  }catch(e){err(e)}
 }
 if(!staff.length){put(root,'p','먼저 직원을 추가하세요.');return}
 if(owner)staff.value=owner
 const url=field('방문할 공개 주소','input')
 url.required=true;url.type='url';url.placeholder='https://www.google.com/'
 const bars=put(root,'div','','browserButtons')
 const status=put(root,'p','');status.setAttribute('role','status')
 const actions=put(root,'div','')
 const log=put(root,'small','')
 const labels={draft:'초안 입력',search:'검색',link:'링크',button:'버튼'}
 const button=(parent,title,fn,cls='')=>{
  const b=put(parent,'button',title,cls);b.type='button';b.onclick=fn;return b
 }
 let revision=0
 async function send(op,data={}){
  const rev=++revision,id=staff.value
  const saved=actions.querySelector('textarea')?.value
  actions.replaceChildren();log.textContent=''
  status.textContent='확인 중…'
  bars.querySelectorAll('button').forEach(b=>b.disabled=b!==stop)
  try{
   const v=await localAction('staff-browser',{owner:id,op,...data})
   if(!root.isConnected||rev!==revision)return
   status.textContent=!v.open?'닫힘 · 직원별 로그인은 이 PC에 유지됩니다.':v.busy?'창을 여는 중입니다.':v.origin?v.origin+' · '+v.title:'직원 창 실행 중 · 화면 읽기를 눌러 주세요.'
   if(!v.items)return
   log.textContent=v.log.map(m=>new Date(m.at).toLocaleTimeString()+' '+labels[m.kind]+(m.observed?m.kind==='draft'?' 입력 확인':' 화면 변화 확인':' 결과 미확인')).join('  /  ')
   const entry=v.log.at(-1)
   const cards=(state.cards||[]).filter(c=>c.stage!=='done'&&[c.assignee,c.author,c.reviewer].includes(id)&&!c.browserEvents?.some(x=>x.id===entry?.id))
   if(entry&&cards.length){
    const select=put(actions,'select','')
    select.setAttribute('aria-label','브라우저 기록을 남길 업무')
    select.add(new Option('참여 업무 선택',''))
    for(const c of cards)select.add(new Option(c.project+' · '+c.text.slice(0,40),c.id))
    button(actions,'마지막 조작을 카드에 기록',async()=>{
     const card=cards.find(c=>c.id===select.value)
     if(!card)return select.focus()
     if(!await inlineCheck(card.project+' · '+card.text.slice(0,50)+'\n'+entry.origin+' · '+labels[entry.kind]+' · '+(entry.observed?'변화 확인':'결과 미확인')+'\n직원명과 시각도 기록합니다. 입력문과 세부 주소는 제외됩니다.'))return
     try{
      await localAction('staff-browser',{op:'record',owner:id,rev:v.rev,confirm:true,event:entry.id,card:card.id,version:card.version})
      await refresh()
      if(rev===revision)send('read')
     }catch(e){err(e)}
    })
   }
   const list=put(actions,'div','','browserList')
   const input=put(actions,'textarea','')
   if(op==='act'&&!v.log.at(-1)?.observed)status.textContent+=' · 결과 미확인. 자동으로 반복하지 않습니다. 직원 창을 확인하세요.'
   if(saved&&(op!=='act'||!v.log.at(-1)?.observed||v.log.at(-1)?.kind!=='draft'))input.value=saved
   input.maxLength=4000;input.rows=4;input.placeholder='검색어나 초안을 입력하세요.'
   input.setAttribute('aria-label','검색어 또는 초안')
   actions.prepend(input)
   for(const x of v.items.sort((a,b)=>Number(a.kind==='link')-Number(b.kind==='link'))){
    button(list,labels[x.kind]+' · '+x.title,async()=>{
     const typed=['draft','search'].includes(x.kind),text=typed?input.value.trim():''
     if(typed&&!text){input.focus();return}
     if(!await inlineCheck(staff.selectedOptions[0].text+' → '+v.origin+'\n'+labels[x.kind]+' · '+x.title+(typed?'\n'+text:'')+(x.kind==='draft'?'\n사이트가 입력과 동시에 자동 저장할 수 있습니다. 게시 버튼은 누르지 않습니다.':'')+'\n진행할까요?'))return
     send('act',{rev:v.rev,index:x.index,text,confirm:true})
    },'option')
   }
   if(!v.items.length)put(list,'small','조작할 항목이 없어요. 직원 창에서 직접 진행한 뒤 화면을 다시 읽으세요.')
  }catch(e){
   if(rev===revision){
    status.textContent=e.message
    if(saved&&op!=='status'){const pending=put(actions,'textarea','');pending.value=saved;pending.setAttribute('aria-label','보존된 초안')}
   }
  }
  finally{if(rev===revision&&root.isConnected)bars.querySelectorAll('button').forEach(b=>b.disabled=false)}
 }
 button(bars,'창 열기',()=>{if(!url.reportValidity())return url.focus();send('open',{url:url.value})},'primary')
 button(bars,'화면 읽기',()=>send('read'))
 button(bars,'창 보기',()=>send('focus'))
 const stop=button(bars,'창 종료',async()=>{if(await inlineCheck('해당 직원의 창과 탭을 모두 닫을까요? 저장하지 않은 입력은 사라질 수 있습니다.'))send('stop')})
 put(root,'p','로그인은 열린 직원 창에서 직접 진행하세요. 처음 연 탭만 조작합니다. 계정과 쿠키는 직원별로 분리되며 자동 조사에는 사용되지 않습니다.')
 button(root,'이 직원의 브라우저 데이터 지우기',async()=>{if(await inlineCheck(staff.selectedOptions[0].text+'의 전용 브라우저 로그인, 쿠키, 방문 기록을 이 PC에서 삭제할까요?'))send('clear',{confirm:true})})
 staff.onchange=()=>{url.value='';send('status')}
 send('status')
}
