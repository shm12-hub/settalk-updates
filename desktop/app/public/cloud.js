'use strict'
const dotGuide='셋톡 팀장으로서 현재 배정된 업무만 처리해 주세요. 셋톡 플러그인이 연결되어 있으면 cloud_queue로 요청을 읽고 dot_plan으로 팀원별 업무를 배정하세요. 플러그인이 없으면 기존 셋톡 팀장 전용 링크를 열어 업무함을 사용하세요. 각 단계의 Codex Cloud 위임 대기 건마다 별도 클라우드 작업을 만들고 완료될 때까지 추적하세요. 실행 보고된 요청은 중복 실행하지 마세요. cloud_report 또는 업무함으로 실제 작업 참조와 결과를 보고하세요. 검토 단계도 반복하고 모든 결과를 종합해 dot_finish 또는 업무함에 제출하세요. Gemini 앱 건은 대표가 직접 처리합니다. PC나 유료 API를 사용하지 말고 구독 포함량만 사용하세요. 크레딧 구매·추가 과금이 필요하거나 실행이 불가능하면 중단하고 사유를 보고하세요. 팀장 링크와 인증 정보를 다른 작업에 복사하지 마세요.'
function put(parent,tag,txt,cls){
 const el=document.createElement(tag);el.textContent=txt;if(cls)el.className=cls;parent.append(el);return el
}
function copyBox(parent,text,caption){
 const area=put(parent,'textarea','','packet');area.value=text;area.readOnly=true;area.setAttribute('aria-label',caption)
 const btn=put(parent,'button',caption,'copyPacket');btn.type='button'
 btn.onclick=async()=>{try{await navigator.clipboard.writeText(text);btn.textContent='복사했어요'}catch{area.focus();area.select();btn.textContent='선택한 내용을 복사하세요'}}
}

function renderPackets(root,task,post){
 root.replaceChildren();root.hidden=!task?.cloud?.length
 if(root.hidden)return
 put(root,'p','실제로 시작한 작업만 보고하세요. 이 화면은 외부 서비스의 실행 여부를 직접 조회하지 않습니다.','explain')
 for(const p of task.cloud){
  const section=put(root,'div','','cloudCard')
  put(section,'h3',p.name+' · '+p.provider)
  put(section,'p',task.phase+' · '+p.status+(p.note?' · '+p.note:''),'phaseText')
  copyBox(section,p.prompt,'지시문 복사')

  const form=put(section,'form',''),label=put(form,'label','보고 내용'),choice=put(label,'select','')
  if(p.status!=='실행 보고')choice.add(new Option('실행 보고','started'))
  choice.add(new Option('결과 제출','result'));choice.add(new Option('보류 사유','blocked'))
  const input=put(form,'textarea','','reportText');input.required=true
  const btn=put(form,'button','등록','primary')
  const notice=put(form,'p','','reportError');notice.setAttribute('role','alert')
  choice.onchange=()=>{input.maxLength=choice.value==='result'?6000:350;input.placeholder=choice.value==='result'?'완료한 작업의 실제 결과를 붙여넣으세요.':choice.value==='started'?'작업 이름 또는 작업 참조를 입력하세요.':'보류한 이유를 알려주세요.'}
  choice.onchange()
  form.onsubmit=async e=>{
   e.preventDefault();btn.disabled=true
   try{await post({id:task.id,round:task.round,member:p.member,action:choice.value,text:input.value})}catch(e){notice.textContent=e.message}finally{btn.disabled=false}
  }
 }
}

function inlineCheck(message,label='확인'){
 if(document.getElementById('inlineCheck'))return Promise.resolve(false)
 return new Promise(resolve=>{
  const panel=put(document.body,'dialog','','inlineCheck')
  panel.id='inlineCheck';panel.setAttribute('role','alertdialog')
  put(panel,'p',message).id='confirmText';panel.setAttribute('aria-labelledby','confirmText')
  const finish=ok=>{panel.close();panel.remove();resolve(ok)}
  panel.oncancel=e=>{e.preventDefault();e.stopPropagation();finish(false)}
  put(panel,'button','취소','option').onclick=()=>finish(false)
  put(panel,'button',label,'primary').onclick=()=>finish(true)
  panel.showModal()
 })
}
