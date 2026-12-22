const services=[
 ['Dot','일정 조율',0,'chatgpt.png','https://chatgpt.com/dots/','ChatGPT에서 초대'],
 ['Codex','개발 · 코드 작성',2,'codex.svg','https://chatgpt.com/codex','ChatGPT 구독 · API'],
 ['Muse','마케팅 · 콘텐츠',1,'muse.svg','https://muse.ai/','전용 링크 초대'],
 ['Pickle','운영 · 조사',2,'pickle.png','https://www.pickle.com/ko','전용 링크 초대'],
 ['','',3,'','', '브라우저 에이전트 전용'],
 ['Gemini','조사 · 분석',4,'gemini.svg','https://gemini.google.com/app','Google AI 구독 · API'],
 ['Claude Code','개발 · 검토',3,'claude.svg','https://claude.ai/code','API 연결'],
 ['Antigravity','개발 · 테스트',5,'agy.png','https://antigravity.google/','공식 사이트 열기'],
 ['ChatGPT','문서 · 기획',0,'chatgpt.png','https://chatgpt.com/','API 연결']
]
function serviceLink(i,label){return ''}
function serviceImage(i){
 const info=services[i]
 return info?.[3]?'<img src="/media/'+info[3]+'" alt="" class="aiMark">':'<span class="aiMark">+</span>'
}
function serviceInfo(i){
 const s=services[i]
 return serviceImage(i)+'<span><b>'+(s[0]||'직접 추가')+'</b><small>'+(i===8&&state?.autoMinutes?'구독 · 예약 · API':s[5])+'</small></span>'
}
function connectionList(){
 const rows=ids=>ids.map(i=>'<div class="serviceRow"><button type="button" data-pick="'+i+'">'+serviceInfo(i)+'</button>'+serviceLink(i,'')+'</div>').join('')
 return '<strong class="groupTitle">셋톡 안에서 실행</strong>'+rows([8,1,5,6])+'<strong class="groupTitle">초대 링크를 여는 에이전트</strong>'+rows([0,2,3,4])
}
function quickLinks(){
 const html=[8,1,5,6,0,2,3,7].map(i=>'<div class="serviceRow"><div>'+serviceInfo(i)+'</div>'+serviceLink(i,'열기')+'</div>').join('')
 show('AI 바로가기','<div id="quickAI">'+html+'</div><button id="moreAI" class="primary full">새 AI 연결</button>')
 $('moreAI').onclick=add
}
