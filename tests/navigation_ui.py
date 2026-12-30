"""Cloud Chromium regression test with isolated databases and no external calls."""
import os
import secrets
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

SERVER = """
import {create,storage} from './desktop/app/server.mjs'
import path from 'node:path'
const dir=process.env.HOME
const dev=storage(path.join(dir,'development'),'settalk-development')
import {office} from './desktop/app/worker/office.js'
const actors=new Map()
for(const name of ['작성직원','검토직원','개발직원','테스트직원','지원직원']){
 const u=await office(dev.DB,'settalk-development','invite',{provider:'codex',name,role:'개발',level:4})
 actors.set(u.id,u)
 await office(dev.DB,null,'enter',{ticket:u.ticket,connector:'codex',chatVersion:1,catalog:[{model:'demo',efforts:['high']}],config:{model:'demo',effort:'high'}})
}
import {createInterface} from 'node:readline'
createInterface({input:process.stdin}).on('line',async line=>{
 const card=dev.readOffice().cards.find(x=>x.project==='AI 검증')
 const person=actors.get(card.assignee)
 const q=dev.DB.officeDesk.questions(person)[0]
 const ref={ticket:person.ticket,id:q.id,stage:'draft'}
 await office(dev.DB,null,'chat-start',ref)
 await office(dev.DB,null,'chat-end',{...ref,...JSON.parse(line)})
 console.log('responded')
})
create(storage(dir),process.env.UI_TOKEN,()=>{},dev).listen(39178,'127.0.0.1',()=>console.log('ready'))
"""
with tempfile.TemporaryDirectory() as home, sync_playwright() as driver:
    token = secrets.token_hex(32)
    proc = subprocess.Popen(['node','--input-type=module','-e',SERVER], stdin=subprocess.PIPE,stdout=subprocess.PIPE,
                            env=dict(os.environ, HOME=home, USERPROFILE=home, UI_TOKEN=token))
    try:
        assert proc.stdout.readline().strip() == b'ready'
        browser = driver.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),
                                         args=['--disable-gpu','--disable-webgl'])
        page = browser.new_page(reduced_motion='reduce',viewport={'width':1920,'height':1080})
        page.set_default_timeout(7000)
        def wait_ui(expression, arg=None):
            for _ in range(140):
                if page.evaluate(expression, arg):
                    return
                page.wait_for_timeout(50)
            raise AssertionError(expression)
        errors = []
        # Newer Chromium reports this inherited cross-document CSS cancellation.
        navigation_warning = 'Transition was aborted because of invalid state. ViewTransition opt-in disabled'
        page.on('pageerror', lambda error: errors.append(str(error)) if str(error) != navigation_warning else None)
        dialogs=[]
        def handle_dialog(d):
            dialogs.append(d.message)
            if '시작할까요?' in d.message and '일반 업무' in d.message: d.dismiss()
            else: d.accept()
        page.on('dialog', handle_dialog)
        page.route('**/*',lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1:39178/') else r.abort())
        page.add_init_script("if(window===window.top)localStorage.personalStarted='yes'")
        page.goto('http://127.0.0.1:39178/choose.html#local='+token)
        page.locator('#choices button').nth(1).click()
        page.wait_for_selector('.zoneLabel')
        page.locator('#deskNav').click()
        page.locator('#deskPane:not([inert]) #deskText').wait_for()
        assert not page.locator('#deskCap').is_visible()
        assert not page.locator('#deskOptions').is_visible()
        assert page.locator('.deskFoot button:visible').count()==2
        page.locator('#officeMenu').click()
        assert page.locator('#menuList button:visible').count()<=8
        assert page.locator('#menuList').get_by_role('button',name='셋톡 완전히 종료',exact=True).is_visible()
        page.get_by_role('button',name='기능 검색').click()
        page.get_by_role('searchbox',name='기능 또는 직원 검색').fill('이번 요청 설정')
        page.get_by_role('button',name='이번 요청 설정').click()
        page.locator('#deskOptions').wait_for()
        for width,height in [(1920,1080),(960,750),(768,1024),(390,844)]:
            page.set_viewport_size({'width':width,'height':height})
            for key in ('deskCriteria','deskMust'):
                box=page.locator('#'+key).bounding_box()
                assert box and box['width']>=160, (width,key,box)
        page.get_by_role('button',name='입력으로 돌아가기').first.click()
        page.locator('#deskText').fill('유지할 미제출 초안')
        page.locator('#home').click()
        page.locator('#deskNav').click()
        assert page.locator('#deskText').input_value()=='유지할 미제출 초안'
        page.locator('#home').click()
        page.locator('#deskNav').click()
        page.get_by_role('button',name='할 일로 저장',exact=True).click()
        page.locator('.deskReceipt button').wait_for()
        assert page.locator('#deskText').input_value()==''
        assert page.evaluate("state.cards.filter(x=>x.text==='유지할 미제출 초안'&&x.stage==='todo'&&!x.assignee).length===1")
        page.locator('.deskReceipt button').click()
        page.locator('#cardDetail').get_by_role('button',name='AI에 맡기기',exact=True).click()
        dialogs.append(page.locator('#inlineCheck p').inner_text())
        page.locator('#inlineCheck .option').click()
        assert dialogs and '일반 업무' in dialogs[-1] and '검토' in dialogs[-1],dialogs
        assert page.evaluate("!state.cards[0].run")
        page.keyboard.press('Escape')
        page.click('#openBoard')
        page.locator('#liveWork').get_by_text('유지할 미제출 초안',exact=True).wait_for()
        page.locator('.workFilters').get_by_text('전체 보드',exact=True).click()
        page.get_by_role('button',name='+ 새 업무',exact=True).click()
        assert not page.locator('#assignee').is_visible()
        page.locator('#routeCard summary').click()
        page.locator('#projectName').fill('가짜 검수')
        page.locator('#cardText').fill('업무 범위 확인')
        page.locator('#targetFloor').select_option('4')
        page.locator('#assignee').select_option(label='작성직원 · 품질 검토 · 개발')
        page.locator('#reviewer').select_option(label='검토직원 · 품질 검토 · 개발')
        page.locator('#createCard button.primary').click()
        page.locator('#board .tile').wait_for()
        page.get_by_role('button',name='브리핑',exact=True).click()
        assert page.get_by_label('팀 범위').input_value()=='4'
        assert page.get_by_label('프로젝트 선택').input_value()=='가짜 검수'
        page.get_by_role('button',name='업무 목록',exact=True).click()
        assert page.get_by_label('팀 범위').input_value()=='4'
        page.locator('#board .tile').click()
        page.get_by_role('button',name='대표가 대신 업무 시작').click()
        page.get_by_role('button',name='업무 목록',exact=True).wait_for()
        page.locator('.boardStages [data-stage=doing]').click()
        page.locator('#board .tile').click()
        page.get_by_placeholder('결과 작성').fill('테스트 보고서')
        page.get_by_role('button',name='대표가 대신 결과 제출').click()
        page.get_by_role('button',name='업무 목록',exact=True).wait_for()
        page.locator('.boardStages [data-stage=review]').click()
        page.locator('#board .tile').click()
        page.get_by_placeholder('검토 의견 작성').fill('검토 통과')
        page.get_by_role('button',name='대표가 대신 대표 승인 요청').click()
        page.get_by_role('button',name='업무 목록',exact=True).wait_for()
        page.keyboard.press('Escape')
        wait_ui("document.querySelector('#reportTab').dataset.pending==='1'&&document.querySelector('#hqApproval').textContent==='결재 1건'")
        page.locator('#home').click()
        page.locator('#hqApproval').click()
        page.get_by_role('button',name='가짜 검수 · 업무 범위 확인').click()
        page.get_by_text('테스트 보고서',exact=True).wait_for()
        approval=page.evaluate("state.cards.find(c=>c.project==='가짜 검수')")
        page.get_by_role('button',name='최종 승인',exact=True).click()
        page.locator('#inlineCheck .primary').click()
        page.get_by_role('button',name='결재할 일 0',exact=True).wait_for()
        wait_ui("!document.querySelector('#reportTab').dataset.pending&&document.querySelector('#hqApproval').textContent==='대표실'")
        page.get_by_role('button',name='받은 결과',exact=True).click()
        page.get_by_text('승인 완료',exact=True).wait_for()
        assert page.evaluate("async c=>{try{await boardPost({id:c.id,version:c.version,action:'approve'});return false}catch{return true}}",approval)
        import json
        def respond(data):
            proc.stdin.write((json.dumps(data)+'\n').encode())
            proc.stdin.flush()
            assert proc.stdout.readline().strip()==b'responded'
            page.evaluate("refresh()")
        page.keyboard.press('Escape')
        page.evaluate("""async()=>{
          await boardPost({action:'new',level:4,project:'AI 검증',text:'모의 요청',assignee:team[0].id,reviewer:team[1].id})
          detail(state.cards.find(x=>x.project==='AI 검증').id)
        }""")
        page.get_by_role('button',name='AI 배정 및 실행').click()
        page.locator('#inlineCheck .primary').click()
        page.get_by_text('업무 취소',exact=True).wait_for()
        respond({'text':'검토 전 초안'})
        page.get_by_text('AI 배정 2/8회',exact=False).wait_for()
        respond({'failed':True,'reason':'network'})
        page.get_by_text('네트워크 오류',exact=True).wait_for()
        for width,height in [(390,844),(768,1024),(960,750),(1920,1080)]:
            page.set_viewport_size({'width':width,'height':height})
            assert page.locator('#modal').evaluate("e=>e.scrollWidth<=e.clientWidth+1"),width
            page.get_by_role('button',name='검토 단계만 재시도').click(trial=True)
        page.get_by_role('button',name='검토 단계만 재시도').click()
        page.locator('#inlineCheck .primary').click()
        page.get_by_text('AI 배정 3/8회',exact=False).wait_for()
        respond({'text':'통과\n요청과 일치'})
        page.keyboard.press('Escape')
        page.locator('#reportTab').click()
        page.get_by_role('button',name='결재할 일 1',exact=True).click()
        page.get_by_role('button',name='AI 검증 · 모의 요청').click()
        page.get_by_role('button',name='최종 승인',exact=True).click()
        page.locator('#inlineCheck .primary').click()
        page.get_by_role('button',name='결재할 일 0',exact=True).wait_for()
        page.get_by_role('button',name='받은 결과',exact=True).click()
        page.get_by_role('button',name='AI 검증 · 모의 요청').click()
        assert '요청과 일치' in page.locator('#cardDetail').inner_text()
        page.keyboard.press('Escape')
        page.click('#openBoard')
        page.locator('#taskWorkspace').wait_for()
        assert not page.locator('#modal').is_visible()
        page.locator('#liveWork').get_by_text('모의 요청',exact=False).first.wait_for()
        assert '검토 전 초안' in page.locator('#liveWork').inner_text()
        for width in [390,768,960,1920]:
            page.set_viewport_size(dict(width=width,height=820))
            for theme in ['dark','light']:
                page.evaluate('v=>document.documentElement.dataset.theme=v',theme)
                assert page.evaluate("['html','#taskWorkspace'].every(s=>{const e=document.querySelector(s);return e.scrollWidth<=e.clientWidth})"),(width,theme)
        page.locator('[data-view=board]').click()
        page.get_by_label('업무·담당자 검색').fill('모의 요청')
        page.locator('#liveWork section').first.get_by_text('모의 요청',exact=False).first.wait_for()
        page.get_by_label('업무·담당자 검색').fill('')
        page.locator('[data-view=live]').click()
        timeline=page.locator('#liveWork').inner_text()
        assert '1970.' not in timeline and '중 진행 중' not in timeline
        page.click('#officeMenu')
        page.get_by_role('button',name='기능 검색').click()
        page.locator('#menuList').get_by_role('button',name='비서실',exact=True).click()
        page.locator('#taskWorkspace').wait_for(state='detached')
        page.locator('#deskPane').wait_for()
        assert not page.locator('main').first.evaluate('e=>e.inert')
        page.click('#openBoard')
        page.keyboard.press('Control+k')
        page.get_by_label('기능 또는 직원 검색').fill('전체 채팅')
        page.locator('#menuList').get_by_role('button',name='전체 채팅',exact=True).click()
        page.locator('#taskWorkspace').wait_for(state='detached')
        page.wait_for_selector('#msg:visible')
        assert not page.locator('main').first.evaluate('e=>e.inert')
        page.set_viewport_size(dict(width=1920,height=900))
        page.locator('#studioNav').click()
        assert not page.locator('#modal').is_visible()
        assert page.locator('body>main').evaluate('e=>e.inert')
        page.fill('#codeGoal','초안 보존 확인')
        page.locator('#projectTabs [aria-pressed=true]').wait_for()
        page.select_option('#projectSession','new')
        wait_ui("document.querySelector('#projectSession')?.value==='new' && document.querySelector('#projectMcp')?.value===''")
        page.select_option('#projectSession','main')
        page.locator('#projectTabs [aria-pressed=true]').wait_for()
        assert page.locator('#projectMode').input_value()=='safe'
        assert page.is_checked('#singleOwner') and not page.is_checked('#peerReview')
        assert page.input_value('#callLimit')=='6'
        assert not page.is_visible('#level1Choice')
        assert page.input_value('#codeGoal')=='초안 보존 확인'
        page.locator('.studioAdvanced > summary').click()
        page.select_option('#projectMode','ask')
        assert page.is_checked('#swarmMode') and page.is_disabled('#swarmMode')
        page.locator('.projectTools > summary').click()
        for width in [390,768,960,1920]:
            page.set_viewport_size(dict(width=width,height=820))
            for theme in ['dark','light']:
                page.evaluate("v=>document.documentElement.dataset.theme=v",theme)
                wait_ui("v=>document.documentElement.classList.contains('night')===(v==='dark')",arg=theme)
                assert page.locator('#projectStudio').evaluate('e=>[e,...e.querySelectorAll("#desk,.studioCenter,.studioSide,.studioRail")].every(x=>x.scrollWidth<=x.clientWidth+1)'),(width,theme)
                assert page.locator('#launchCode').is_visible()
                assert page.locator('#projectSession').is_visible()
        page.keyboard.press('Escape')
        # Identical remaining call count, different next steps. No provider calls.
        project_url='http://127.0.0.1:39178/local/project'
        job=dict(id='retry-test',goal='한도 확인',root='/synthetic',engine=7,members=[],tasks=[],
                 rounds=[],reviews=[],events=[],limit=6,calls=5,maxRounds=3,review=True)
        def project_status(route):
            route.fulfill(json=dict(job=job,staff=[],sessions=[]))
        page.route(project_url,project_status)
        retry=page.locator('#runInfo [data-project-op="retry"]')
        job.update(status='실패',retryBlock='수정과 독립 검토에 최소 2회가 필요하지만 1회 남았습니다.')
        page.click('#studioNav')
        page.locator('#runInfo').get_by_text(job['retryBlock'],exact=True).wait_for()
        assert retry.count()==0
        page.keyboard.press('Escape')
        job.update(status='확인 대기',retryBlock='',checked=True,edit=['a.js'],before={'a.js':'const a=1'},after={'a.js':'const a=2'})
        page.click('#studioNav')
        retry.wait_for()
        assert retry.inner_text()=='검토만 다시 요청'
        page.keyboard.press('Escape')
        job.update(status='중단됨',calls=6,retryCalls=0)
        page.click('#studioNav')
        retry.wait_for()
        assert retry.inner_text()=='저장된 결과 이어서 확인 · AI 호출 없음'
        page.keyboard.press('Escape')
        page.unroute(project_url,project_status)
        print('PASS retry notice and final review action with one call left')
        page.click('#openBoard')
        page.locator('#liveTools summary').click()
        page.locator('#liveTools').get_by_text('자동화',exact=True).click()
        page.locator('#workShortcuts summary').click()
        page.locator('#workShortcuts select').select_option('3')
        page.locator('#workShortcuts select:enabled').wait_for()
        assert page.evaluate("async()=> (await localAction('parallel')).limit") == 3
        page.keyboard.press('Escape')
        for width,height in [(1920,1080),(960,750),(768,1024),(390,844)]:
            page.set_viewport_size({'width':width,'height':height})
            page.locator('#officeMenu').click()
            page.locator('#menuList').get_by_role('button',name='직원 브라우저',exact=True).click()
            page.get_by_text('닫힘 · 직원별 로그인',exact=False).wait_for()
            assert page.locator('#modal').evaluate("e=>e.scrollWidth<=e.clientWidth+1"),width
            page.keyboard.press('Escape')
            for spot,action in [('회의실','＋ 회의 시작'),('라운지','＋ 라운지 대화')]:
                page.locator('#officeMenu').click()
                page.locator('#menuList').get_by_role('button',name=spot,exact=True).click()
                page.get_by_role('button',name=action).click()
                assert page.locator('#groupPlace').input_value()==spot
                assert page.locator('#modal').evaluate("e=>e.scrollWidth<=e.clientWidth+1"),(width,spot)
                page.keyboard.press('Escape')
        summary=page.evaluate("""()=>{
          const group={id:'meet',title:'모의 회의',place:'회의실',ids:['a','b']}
          const messages=[{group,turn:0,roundId:'r',time:1,topic:'일정',body:'일정'},
            {group,turn:2,roundId:'r',time:2,reply:'금요일',body:'의견 취합'},
            {group:{id:'talk',title:'잡담',place:'라운지',ids:['a','b','c']},turn:0,topic:'아이디어',body:'아이디어',time:3}]
          return conversations.collect({...state,huddle:{messages}},{}).map(r=>[r.place,r.round?.topic,r.round?.conclusion])
        }""")
        assert ['회의실','일정','금요일'] in summary and ['라운지','아이디어',None] in summary,summary
        page.reload()
        page.locator(".zoneLabel").first.wait_for(state="attached")
        wait_ui("state?.cards?.some(c=>c.project==='AI 검증'&&c.stage==='done'&&c.result==='검토 전 초안')")
        page.locator('.zoneLabel').first.wait_for(state='attached')
        wait_ui("state?.cards?.some(c=>c.project==='가짜 검수'&&c.stage==='done')")
        page.keyboard.press('Escape')
        page.locator('#officeMenu').click()
        page.get_by_role('button',name='업데이트',exact=True).click()
        page.locator('[data-device-section=update][open]').wait_for()
        page.keyboard.press('Escape')
        page.locator('#officeMenu').click()
        if not page.get_by_role('button',name='모바일 동기화',exact=True).is_visible(): page.get_by_role('button',name='기능 검색').click(); page.get_by_label('기능 또는 직원 검색').fill('모바일 동기화')
        page.get_by_role('button',name='모바일 동기화',exact=True).click()
        page.locator('[data-device-section=mobile][open]').wait_for()
        page.keyboard.press('Escape')
        page.evaluate("""()=>{const original=localAction;localAction=(op,d)=>op==='project'&&d?.op==='status'
         ?Promise.resolve({job:null,staff:team.map(a=>({...a,model:'demo'}))}):original(op,d);openProjectDesk()}""")
        candidates=page.locator('#crewPick .projectCandidate input')
        candidates.first.wait_for()
        assert candidates.count() >= 4
        for i in range(3):
            candidates.nth(i).check()
        assert candidates.nth(3).is_disabled()
        assert page.locator('#crewPick > small').inner_text().startswith('선택 3/3')
        page.get_by_role('searchbox',name='실무 후보 검색').fill('없는 이름')
        assert page.locator('#crewPick .projectCandidate:visible').count()==0
        page.get_by_role('searchbox',name='실무 후보 검색').fill('')
        assert candidates.nth(0).is_checked()
        page.evaluate("""()=>{
          const fixture={id:'fake-id',goal:'로컬 검토',root:'/fake',status:'실행 중',events:['준비'],
             edit:['test.js'],before:{'test.js':'let x=1'},after:{'test.js':'let x=2'},tasks:[{candidate:{branch:'test-local'}}],
             roomLog:[{name:'담당',text:'임시 결과'}],stream:[{at:Date.now(),kind:'PTY',text:'fixture output'}],
             pending:[{id:'approval',name:'MCP 일회 요청',onceOnly:true}]}
          const old=localAction
          localAction=(op,d)=>op==='project'&&d.op==='status'?Promise.resolve({job:fixture,staff:[],sessions:[{slot:'main',...fixture}]}):old(op,d)
          openProjectDesk()
        }""")
        page.locator('.studioConsole pre').wait_for()
        assert 'fixture output' in page.locator('.studioConsole pre').inner_text()
        assert '항상 허용' not in page.locator('.projectActions').inner_text()
        assert 'MCP 일회 요청' in page.locator('.projectActions').inner_text()
        assert 'test-local' in page.locator('.studioRefs').inner_text()
        page.click('#projectTabs [data-key=diff]')
        page.locator('.diffPane summary').first.click()
        assert page.locator('.patchLine').count()>=2
        page.keyboard.press('Escape')
        assert not page.locator('body>main').evaluate('e=>e.inert')
        info=page.evaluate("""()=>{
          const record={id:'fixture-revenue',title:'소재 조사 중',posted:false}
          const synthetic={...state,reports:[record],huddle:{messages:[
            {id:'root',project:record.id,body:'소재 요청',by:'대표',recipient:'직원',time:1,status:'취소'},
            {id:'child',parent:'root',project:record.id,reply:'보존된 결과',by:'대표',recipient:'직원',time:2,status:'완료'}
          ]}}
          return conversations.collect(synthetic,{})[0]
        }""")
        assert info['status']=='취소됨' and info['title']=='콘텐츠 프로젝트'
        assert any(line.get('text')=='보존된 결과' for line in info['lines'])
        assert not any(line.get('text')=='취소' for line in info['lines'])
        page.goto('http://127.0.0.1:39178/office.html')
        page.locator('.zoneLabel').first.wait_for(state='attached')
        wait_ui("state&&Array.isArray(state.cards)")
        assert page.evaluate("!state.cards.some(c=>c.project==='가짜 검수')")
        assert not errors, errors
        print('PASS: input width at four sizes, draft, team/project scope, save-to-approval flow, mobile and update shortcuts')
    finally:
        proc.terminate()
        proc.wait(timeout=10)
