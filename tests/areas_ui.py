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
create(storage(dir),process.env.UI_TOKEN,()=>{},dev).listen(39178,'127.0.0.1',()=>console.log('ready'))
"""
with tempfile.TemporaryDirectory() as home, sync_playwright() as driver:
    token = secrets.token_hex(32)
    proc = subprocess.Popen(['node','--input-type=module','-e',server], stdout=subprocess.PIPE,
                            env=dict(os.environ, HOME=home, USERPROFILE=home, UI_TOKEN=token))
    try:
        assert proc.stdout.readline().strip() == b'ready'
        browser = driver.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--no-sandbox','--disable-gpu','--disable-webgl'])
        page = browser.new_page(reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script("localStorage.personalStarted='yes'")
        page.set_default_timeout(12000)
        root='http://127.0.0.1:39178/office.html'
        page.goto(root+'?space=development#local='+token)
        page.wait_for_selector('.zoneLabel')
        page.evaluate('''async()=>{
          await api('register-staff',{provider:'browser',name:'테라',role:'개발',level:2,rank:'직원',expectedOffice:state.officeCode})
          await refresh()
        }''')
        assert page.locator('#zones [data-level]').count()==5
        page.click('#zones [data-level="4"]',button='right')
        assert page.evaluate("document.activeElement.id==='areaName4'")
        for n,name in [(4,'QA'),(8,'지원'),(1,'팀'),(2,'개발본부'),(6,'디자인팀')]:
            page.fill('#areaName'+str(n),name)
        page.click('#areaEditor .primary')
        page.wait_for_selector('#areaEditor',state='hidden')
        assert page.evaluate("levels[2]==='개발본부'&&levels[8]==='지원'&&team[0].level===2")
        assert '지원' in page.locator('#zones [data-level="8"]').inner_text()
        page.reload()
        page.wait_for_selector('.zoneLabel')
        assert page.locator('#zones [data-level="4"]').inner_text()=='QA'
        print('PASS five labels, right-click, same staff, reload')
        a=page.locator('#seats .seat').filter(has_text='테라').first.locator('span').first.bounding_box()
        b=page.locator('#zones [data-level="6"]').bounding_box()
        page.mouse.move(a['x']+a['width']/2,a['y']+a['height']/2)
        page.mouse.down()
        page.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2,steps=5)
        page.mouse.up()
        page.wait_for_timeout(1400)
        assert page.evaluate('team[0].level===6'),page.locator('.placementNotice').text_content()
        print('PASS drag onto renamed area')
        page.click('#people')
        assert page.locator('#crewList option:checked').all_text_contents().count('디자인팀')>=1
        page.click('.areaEditLink')
        page.click('#areaEditor .areaActions button:first-child')
        page.click('#areaEditor .primary')
        page.wait_for_selector('#crew')
        assert page.evaluate("levels[2]==='개발'&&levels[8]==='비서실'&&team[0].level===6")
        page.click('#close')
        page.goto(root)
        page.wait_for_selector('.zoneLabel')
        assert page.evaluate("levels[2]==='블로그'")
        page.click('#officeMenu')
        page.get_by_role('button',name='기능 검색').click()
        page.get_by_label('기능 또는 직원 검색').fill('팀(방) 추가')
        page.locator('#menuList button').filter(has_text='팀(방) 추가').click()
        page.wait_for_selector('#areaEditor')
        assert not errors, errors
        print('PASS employee list, reset, office isolation and menu')
        browser.close()
    finally:
        if errors: print(errors)
        proc.terminate()
        proc.wait()
