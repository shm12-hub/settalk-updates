"""Optional browser smoke test. Run from the repo root with Python Playwright and port 39178 free."""
import os
import secrets
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

server = """
import {launchCodes} from './desktop/app/launch-access.mjs'
import {create,storage} from './desktop/app/server.mjs'
import path from 'node:path'
const dir=process.env.HOME
const dev=storage(path.join(dir,'development'),'settalk-development')
const codes=launchCodes()
create(storage(dir),process.env.UI_TOKEN,()=>{},dev,{codes}).listen(39178,'127.0.0.1',()=>console.log('ready'))
process.stdin.once('data',()=>console.log(codes.issue()))
"""
with tempfile.TemporaryDirectory() as home, sync_playwright() as driver:
    token = secrets.token_hex(32)
    proc = subprocess.Popen(['node','--input-type=module','-e',server], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            env=dict(os.environ, HOME=home, USERPROFILE=home, UI_TOKEN=token))
    try:
        assert proc.stdout.readline().strip() == b'ready'
        browser = driver.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'), args=['--disable-gpu','--disable-webgl'])
        page = browser.new_page();page.set_default_timeout(10000)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.add_init_script("localStorage.personalStarted='yes'")
        proc.stdin.write(b'issue'); proc.stdin.flush()
        code=proc.stdout.readline().decode().strip()
        page.goto('http://127.0.0.1:39178/choose.html#launch='+code)
        page.locator('#choices button').nth(1).click()
        page.wait_for_selector('.zoneLabel')
        assert 'space=development' in page.url
        for mode in ('dark','light'):
            page.evaluate('mode=>document.documentElement.dataset.theme=mode',mode)
            page.wait_for_function("mode=>document.documentElement.dataset.mode===mode",arg=mode)
            assert page.locator('body>header').bounding_box()['height']==44
            assert page.locator('body>header nav').bounding_box()['width']==44
        page.click('#toggleChat')
        divider=page.locator('.splitter')
        divider.press('ArrowLeft')
        page.wait_for_function("()=>Math.abs(document.getElementById('chatSide').getBoundingClientRect().width-420)<0.5")
        divider.press('ArrowRight')
        page.click('#toggleChat')
        page.select_option('#hqLight','22')
        page.select_option('#hqSeason','3')
        page.select_option('#teamZoom','floor:6')
        page.wait_for_function('()=>zoom===2.25')
        page.click('#reset')
        page.wait_for_function('()=>zoom===1')
        print('PASS HQ theme, header, rail, keyboard divider, night, winter and floor zoom')
        page.emulate_media(reduced_motion='reduce')
        page.wait_for_selector('html[data-motion=off]',state='attached')
        assert page.evaluate("paused&&getComputedStyle($('officeMenu')).transitionDuration==='0s'")
        page.click('#officeMenu')
        assert page.evaluate("!document.getAnimations().some(a=>a.id==='settalkEnter')")
        page.locator('#menuList button').filter(has_text='애니메이션 켜기').click()
        assert page.evaluate("!paused&&getComputedStyle($('officeMenu')).transitionDuration!=='0s'")
        page.reload()
        page.wait_for_selector('.zoneLabel')
        assert page.evaluate("!paused&&officeMotion.mode==='on'")
        old, seconds = page.evaluate('[drawKey,elapsed]')
        page.wait_for_function("([key,t])=>drawKey!==key&&elapsed>t&&cv.getContext('2d')!==null&&cv.width===640",arg=[old,seconds])
        def wait_camera():
            assert page.evaluate('''async()=>{
              const until=performance.now()+6000
              while(cameraTween&&performance.now()<until)await new Promise(requestAnimationFrame)
              return !cameraTween
            }''')
        page.click('#plus')
        wait_camera()
        assert page.evaluate('Math.abs(zoom-1.15)<.001')
        page.evaluate('''()=>{
          const el=$('room'),rect=el.getBoundingClientRect()
          for(let i=0;i<2;i++)el.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2}))
          if(!cameraTween||cameraTween.target.zoom<1.5)throw Error('wheel input lost')
        }''')
        wait_camera()
        assert page.evaluate('zoom>1.5')
        page.click('#reset')
        wait_camera()
        assert page.evaluate("zoom===1&&getComputedStyle(document.querySelector('nav'),'::before').transitionDuration!=='0s'")
        print('PASS animation enable, system preference, reload, idle motion, zoom and reset')
        page.evaluate("""async()=>{for(const name of ['첫직원','둘직원'])await api('register-staff',
          {provider:'browser',name,role:'개발',level:2,rank:'직원',expectedOffice:state.officeCode});await refresh()}""")
        assert page.evaluate('''()=>{
          $('officeMenu').click()
          const items=[...document.querySelectorAll('#menuList button')]
          const wave=items.flatMap(el=>el.getAnimations().filter(a=>a.id==='settalkEnter'))
          const staggered=wave.length>=2&&wave[0].effect.getTiming().delay<wave[1].effect.getTiming().delay
          items.find(x=>x.textContent.includes('직원 관리')).click()
          const crew=document.querySelector('#crewList .crewCard')?.getAnimations().some(a=>a.id==='settalkEnter')
          modal.close()
          return staggered&&crew
        }''')
        page.click('#chatTab')
        page.fill('#roomSearch','비서')
        assert page.locator('.talkItem:visible').count()==1
        page.press('#roomSearch','Enter')
        if page.locator('#automationNav').is_visible(): page.click('#automationNav')
        else:
            page.click('#officeMenu')
            page.get_by_role('button',name='자동화 설정').click()
        page.get_by_role('button',name='직원별 자동 실행').click()
        page.wait_for_selector('#individualBox')
        page.click('#close')

        def jump(name):
            page.keyboard.press('Control+k')
            page.fill('#actionBox input',name)
            page.press('#actionBox input','Enter')
            page.wait_for_selector('#msg:visible')
        jump('첫직원')
        page.fill('#msg','첫 번째 초안')
        page.once('dialog',lambda dialog: dialog.accept())
        page.locator('#compose input[type=file]').set_input_files(dict(name='sample.txt',mimeType='text/plain',buffer=b'test'))
        page.locator('#inlineCheck .primary').click()
        page.wait_for_selector('#compose .docTray:visible')
        jump('둘직원')
        assert not page.input_value('#msg') and not page.locator('#compose .docTray').is_visible()
        jump('첫직원')
        assert page.input_value('#msg')=='첫 번째 초안' and page.locator('#compose .docTray').is_visible()
        for width in (1280, 1024, 821, 768, 390, 320):
            page.set_viewport_size(dict(width=width,height=680))
            page.click('#home')
            assert page.evaluate("""()=>['home','chatTab','people','openBoard','deskNav'].every(id=>{
              const r=document.getElementById(id).getBoundingClientRect()
              return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight
            })"""),width
        page.click('#deskNav')
        page.wait_for_selector('#deskPane')
        assert not errors, errors
        print('PASS development navigation, staff search, private draft and attachment isolation, six viewport widths')
        browser.close()
    finally:
        proc.terminate()
        proc.wait()
