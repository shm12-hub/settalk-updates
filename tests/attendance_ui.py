"""Linux mock CLI and browser test. Run from repo root with port 39178 free."""
from pathlib import Path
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
if os.name!='posix':
    raise SystemExit('Run with POSIX shell mocks only')
with tempfile.TemporaryDirectory() as home, sync_playwright() as driver:
    tools=Path(home)/'.settalk/personal-v3/tools'
    tools.mkdir(parents=True)
    cli=tools/'codex'
    cli.write_text("""#!/bin/sh
case "$1" in
 login) if test -f "$0.out";then echo 'Not logged in';else echo 'Logged in using ChatGPT';fi;;
 debug) echo '[{"visibility":"list","slug":"gpt-6.2-sol","supported_reasoning_levels":["medium"]}]';;
 exec) sleep 4;echo called >> "$0.calls";cat >/dev/null;echo '{"type":"item.completed","item":{"type":"agent_message","text":"테스트 답변 완료"}}';;
esac
""")
    cli.chmod(0o755)
    agy=tools/'agy'
    agy.write_text('#!/bin/sh\necho "Not signed in"\n')
    agy.chmod(0o755)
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
        page.goto('http://127.0.0.1:39178/office.html#local='+token)
        page.wait_for_selector('.zoneLabel')
        page.evaluate("""async()=>{
          const data=await api('register-staff',{provider:'codex',name:'테라',role:'개발',level:2,rank:'직원',expectedOffice:state.officeCode})
          await pcCall('check',{provider:'codex'})
          await pcCall('bind',{...data,provider:'codex',fresh:true})
          await refresh()
          conversations.enter('')
        }""")
        page.click('#rollCall')
        page.get_by_text('접속 중 1명 · 테라',exact=True).wait_for()
        print('PASS attendance button with active seat')
        page.click('#rollResult button:last-child')
        page.once('dialog',lambda dlg:dlg.accept())
        page.fill('#msg','@전체 출석체크')
        page.press('#msg','Enter')
        page.locator('#inlineCheck .primary').click()
        page.locator('#log').get_by_text('테스트 답변 완료',exact=True).wait_for(timeout=24000)
        assert not page.evaluate('state.log.some(m=>m.orderId)')
        assert (tools/'codex.calls').read_text().splitlines()==['called']
        print('PASS text broadcast mock CLI reply once')
        page.click('#rollCall')
        (tools/'codex.out').touch()
        page.click('#rollResult button:first-of-type')
        page.locator('[data-provider-check=agy]').filter(has_text='다시 로그인 필요').wait_for()
        page.locator('[data-pc-person]').filter(has_text='다시 로그인 필요').wait_for()
        assert not page.locator('.testSeat').is_visible()
        print('PASS active seat but signed out')
        (tools/'codex.out').unlink()
        page.click('.recheck')
        page.wait_for_selector('.testSeat')
        assert page.locator('[data-pc-person]').evaluate("el=>getComputedStyle(el).color")=='rgb(21, 128, 61)'
        page.once('dialog',lambda dlg:dlg.accept())
        page.click('.testSeat')
        page.locator('#inlineCheck .primary').click()
        page.wait_for_selector('#seats .signal.doing',state='attached')
        assert page.locator('#seats .signal.doing').first.evaluate('el=>getComputedStyle(el).backgroundColor')=='rgb(220, 38, 38)'
        page.locator('#log').get_by_text('테스트 답변 완료',exact=True).last.wait_for()
        page.wait_for_selector('#seats .signal.idle',state='attached')
        assert page.locator('#seats .signal.idle').first.evaluate('el=>getComputedStyle(el).backgroundColor')=='rgb(22, 163, 74)'
        print('PASS green online, red while executing, green after reply')
        assert (tools/'codex.calls').read_text().splitlines()==['called','called']
        print('PASS verified real chat route using mock CLI once')
        page.evaluate('''async()=>{
          for(const name of ['수진','정민']){
            const d=await api('register-staff',{provider:'codex',name,role:'개발',level:2,rank:'직원',expectedOffice:state.officeCode})
            await pcCall('bind',{...d,provider:'codex',fresh:true})
          }
          await refresh()
          const ids=(await api("state")).team.filter(a=>a.provider==='codex').map(a=>a.id)
          if(ids.length!==3)throw Error("missing staff")
          window.sampleId=(await api('send',{text:'@전체 점검',broadcast:ids,expectedOffice:state.officeCode})).id
        }''')
        saw_queue=False
        for _ in range(110):
            q,replies=page.evaluate('''async()=>{
              const s=await api('state')
              return [s.queue,s.log.filter(m=>m.replyTo===window.sampleId).map(m=>m.from)]
            }''')
            if sum(x['running'] for x in q)==2 and any(x['position']==1 and x['waiting']==1 for x in q):
                saw_queue=True
            if not q and len(replies)==3:
                break
            page.wait_for_timeout(200)
        assert saw_queue and len(set(replies))==3,(q,replies,saw_queue)
        assert len((tools/'codex.calls').read_text().splitlines())==5
        print('PASS two workers active, third queued, all three replied once')
        assert not errors,errors
        browser.close()
    finally:
        if errors: print(errors)
        proc.terminate()
        proc.wait()
