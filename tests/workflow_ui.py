"""Optional browser smoke test. Run from the repo root with Python Playwright and port 39178 free."""
import os
import secrets
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

server = """
import {create,storage} from './desktop/app/server.mjs'
import path from 'node:path'
const dir=process.env.HOME
const dev=storage(path.join(dir,'development'),'settalk-development')
import {office} from './desktop/app/worker/office.js'
const u=await office(dev.DB,'settalk-development','invite',{provider:'codex',name:'tester',role:'개발'})
await office(dev.DB,null,'enter',{ticket:u.ticket,connector:'codex',chatVersion:1,catalog:[{model:'demo',efforts:['high']}],config:{model:'demo',effort:'high'}})
create(storage(dir),process.env.UI_TOKEN,()=>{},dev).listen(39178,'127.0.0.1',()=>console.log('ready'))
"""
with tempfile.TemporaryDirectory() as home, sync_playwright() as driver:
    token = secrets.token_hex(32)
    proc = subprocess.Popen(['node','--input-type=module','-e',server], stdout=subprocess.PIPE,
                            env=dict(os.environ, HOME=home, USERPROFILE=home, UI_TOKEN=token))
    try:
        assert proc.stdout.readline().strip() == b'ready'
        browser = driver.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--disable-gpu','--disable-webgl'])
        page = browser.new_page();page.set_default_timeout(10000)
        errors = []
        # Newer Chromium reports this inherited cross-document CSS cancellation.
        navigation_warning = 'Transition was aborted because of invalid state. ViewTransition opt-in disabled'
        page.on('pageerror', lambda error: errors.append(str(error)) if str(error) != navigation_warning else None)
        # Exercise the built studio's private helpers without exposing them in production.
        from pathlib import Path
        bundle=Path('desktop/app/public/studio.js').read_text()
        hook='function reviewLines('
        assert bundle.count(hook)==1
        bundle=bundle.replace(hook,'Object.assign(window,{reviewLines,staticReview});'+hook)
        page.route('**/studio.js*',lambda r:r.fulfill(body=bundle,content_type='text/javascript'))
        page.add_init_script("if(window===window.top)localStorage.personalStarted='yes'")
        page.goto('http://127.0.0.1:39178/choose.html#local='+token)
        page.locator('#choices button').nth(1).click()
        page.wait_for_selector('.zoneLabel')
        page.evaluate("""async()=>{secretaryUI.paint(true,await localAction('secretary',{op:'view'}));document.querySelector('#deskIndex').click()}""")
        page.locator('#deskList summary').click()
        page.get_by_label('한도 대상').select_option(index=1)
        page.get_by_label('하루 배정 한도').fill('7')
        page.get_by_text('한도 저장',exact=True).click()
        page.locator('#deskList details:not([open])').wait_for()
        page.evaluate("""async()=>{modal.close();const v=await localAction('secretary',{op:'view'});if(v.usage.caps[0].limit!==7)throw Error('limit');secretaryUI.individual(v,1)}""")
        page.get_by_text('실행 도구 · 매회 조사와 결과 저장').click()
        page.get_by_label('실행 전 조사처').select_option('web')
        page.get_by_label('웹 탐색 시작 주소').fill('https://shop.example/')
        page.get_by_placeholder('검색어 · 예) 노트북 배터리').fill('phone')
        page.get_by_role('button',name='직원 브라우저 열기').click()
        page.get_by_text('닫힘 · 직원별 로그인',exact=False).wait_for()
        page.get_by_text('← 자동화 설정으로').click()
        assert page.get_by_label('웹 탐색 시작 주소').input_value()=='https://shop.example/'
        page.get_by_label('실행 전 조사처').select_option('samsung')
        page.get_by_placeholder('제목에 포함',exact=False).fill('신제품')
        page.get_by_label('사이트당 기사 수').select_option('3')
        page.get_by_label('조사 실패 시',exact=False).check()
        page.get_by_label('다음 목록도',exact=False).check()
        page.get_by_label('수집한 내용이',exact=False).check()
        page.get_by_text('무인 운영 · 시간대와 하루 실행 횟수').click()
        page.get_by_label('자동 시작 가능 시각').select_option('22')
        page.get_by_label('자동 시작 마감 시각').select_option('6')
        page.get_by_label('하루 자동 시작 횟수',exact=False).fill('5')
        page.get_by_label('완료 후 직원별',exact=False).check()
        page.get_by_placeholder('예) 다음 주',exact=False).fill('출시 요약')
        page.locator('#individualBox').get_by_text('설정 저장',exact=True).click()
        page.get_by_text('저장했어요. 다음 실행부터 적용돼요.').wait_for()
        assert page.get_by_label('실행 전 조사처').input_value()=='samsung'
        assert page.get_by_label('사이트당 기사 수').input_value()=='3'
        assert page.get_by_label('하루 자동 시작 횟수',exact=False).input_value()=='5'
        assert page.get_by_label('자동 시작 가능 시각').input_value()=='22'
        assert page.get_by_label('다음 목록도',exact=False).is_checked()
        assert page.get_by_label('수집한 내용이',exact=False).is_checked()
        assert page.get_by_label('조사 실패 시',exact=False).is_checked()
        assert page.get_by_label('완료 후 직원별',exact=False).is_checked()
        page.get_by_label('실행 전 조사처').select_option('docs')
        page.get_by_label('공식 문서 시작 주소').fill('https://docs.python.org/ko/3/')
        page.get_by_placeholder('검색어 · 예').fill('asyncio')
        page.locator('#individualBox').get_by_text('설정 저장',exact=True).click()
        page.wait_for_function("""async()=> (await localAction("secretary",{op:"view"})).individual[0].research.kind==="docs" """)
        assert page.evaluate("""async()=> (await localAction('secretary',{op:'view'})).individual[0].research.start""")=='https://docs.python.org/ko/3/'
        page.evaluate("""async()=>{
         const a=(await localAction('secretary',{op:'view'})).people[1].staff[0]
         show('직원 경험','<div id="memoryTest"></div>')
         const original=localAction
         localAction=(op,d)=>d?.op==='memory-view'?Promise.resolve({revision:1,note:'',enabled:true,entries:[{key:'sample',at:123,goal:'문서 검사',lesson:'출처 점검',result:'private-content'}]}):original(op,d)
         secretaryUI.memories(document.querySelector('#memoryTest'),a,()=>{})
        }""")
        page.locator('#memoryTest summary').first.click()
        page.locator('#memoryTest summary').nth(1).click()
        page.get_by_text('이 경험으로 스킬 만들기',exact=True).click()
        page.get_by_text('검토한 스킬 등록',exact=True).click()
        page.get_by_text('등록 완료 · 비서실에서',exact=False).wait_for()
        skill=page.evaluate("""async()=> (await localAction('secretary',{op:'view'})).skills.items.at(-1)""")
        assert skill['name']=='문서 검사' and 'private-content' not in str(skill)
        print('PASS docs configuration and private-result-free skill creation')
        assert page.evaluate('reviewLines("a\\nb\\nc\\nd","A\\nb\\nc\\nD").lines.length')==4
        assert not errors,errors
        page.evaluate("""()=>{
         modal.close()
         const area=document.createElement('div')
         document.body.append(area)
         staticReview(area,{'demo.html':'<p>원본</p>'},{'demo.html':'<link rel="stylesheet" href="theme.css"><p>수정안</p><script>document.body.textContent="bad"</script><img src="https://invalid.example/fail">','theme.css':'p{color:green}'},'demo.html')
         area.querySelector('details').open=true
        }""")
        frame=page.frame_locator('iframe[title="정적 화면 미리보기"]')
        frame.get_by_text('수정안',exact=True).wait_for()
        assert frame.locator('p').evaluate('el=>getComputedStyle(el).color')=='rgb(0, 128, 0)'
        assert not frame.locator('img').get_attribute('src')
        page.get_by_label('미리보기 너비').select_option('834')
        page.get_by_label('미리보기 버전').select_option('before')
        frame.get_by_text('원본',exact=True).wait_for()
        assert not errors,errors
        print('PASS sandboxed project preview, CSS, blocked scripts and image requests')
        print('PASS desktop staff cap, browser schedule, archive persistence')
        from pathlib import Path
        def route(r):
            url=r.request.url
            if url.startswith('http://localhost:8898/'):
                r.fulfill(path=Path('desktop/app/mobile')/url.split('/')[-1].split('?')[0])
            elif '/auth/' in url:r.fulfill(json={'user':{'id':'demo'},'access_token':'a','refresh_token':'b','expires_in':3600})
            elif 'st_sections' in url:
                row=dict(urgent=True,key='desk:task',at=1234,title='모의 검토',kind='개별 자동화',control=dict(action='pause',version='rev',priority='urgent'),author='직원',status='확인 필요',parts=[['제출','보고 예제']])
                r.fulfill(json=[dict(slot='staff',stamp='a',payload={'team':[],'title':'test'}),dict(slot='work',stamp='b',payload={'inbox':{'grant':'demo','offices':[{'title':'회사','id':'main','rows':[row]}]}})])
            else:r.fulfill(json=[])
        page.route('**/*',route)
        for w in [390,834]:
            page.set_viewport_size({'width':w,'height':844})
            page.goto('http://localhost:8898/index.html')
            page.fill('input[type=email]','a@example.org')
            page.fill('input[type=password]','demo')
            page.click('#login button')
            page.get_by_text('보고 1',exact=True).click()
            page.get_by_label('보고서 검색').fill('없는 검색어')
            assert page.locator('.reportList summary').count()==0
            page.get_by_text('초기화',exact=True).click()
            page.locator('.reportList summary').click()
            if w==834:
                page.locator('.reading h2').wait_for()
                page.set_viewport_size({'width':650,'height':844})
                page.locator('.reportList details[open] pre').wait_for()
                page.set_viewport_size({'width':834,'height':844})
                page.locator('.reading h2').wait_for()
            page.get_by_text('새 배정 일시 정지',exact=True).wait_for()
            page.get_by_text("우선 배정",exact=True).wait_for()
            with page.expect_download() as saved:page.get_by_text('텍스트 저장').click()
            assert '보고 예제' in saved.value.path().read_text()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert not errors,errors
            print('PASS mobile controls and report download',w)
    finally:
        proc.terminate();proc.wait()
