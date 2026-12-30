"""Optional browser smoke test. Run from the repo root with Python Playwright and ports 39178 and 39179 free."""
import os
import csv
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
create(storage(dir),process.env.UI_TOKEN,()=>{},dev,{codes,dynamicPort:true}).listen(39178,'127.0.0.1',()=>console.log('ready'))
process.stdin.once('data',()=>console.log(codes.issue()))
"""
with tempfile.TemporaryDirectory() as home, sync_playwright() as driver:
    token = secrets.token_hex(32)
    proc = subprocess.Popen(['node','--input-type=module','-e',server], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                            env=dict(os.environ, HOME=home, USERPROFILE=home, UI_TOKEN=token))
    errors=[];page=None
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
        page.set_viewport_size(dict(width=1440,height=900))
        page.click('#home')
        page.wait_for_selector('#officeSummary')
        drawer=page.locator('#officeSummary')
        toggle=page.locator('.summaryToggle')
        for width in [960,1040,1100,1199]:
            page.set_viewport_size(dict(width=width,height=810))
            toggle.wait_for()
            assert not drawer.is_visible()
            for chat in (False,True):
                page.click('#chatTab' if chat else '#home')
                toggle.click()
                drawer.wait_for()
                assert toggle.get_attribute('aria-expanded')=='true'
                assert page.evaluate("()=>{const r=document.querySelector('#officeSummary').getBoundingClientRect();return r.right<=innerWidth&&r.left>=0&&r.bottom<=innerHeight+1}")
                if chat:
                    page.keyboard.press('Escape')
                else:
                    drawer.get_by_text('접기',exact=True).click()
                assert not drawer.is_visible() and toggle.get_attribute('aria-expanded')=='false'
            page.click('#home')
        page.set_viewport_size(dict(width=1440,height=900))
        drawer.wait_for()
        drawer.get_by_text('부서 구성').click()
        page.select_option('#officePreset',label='기관 행정')
        assert page.input_value('#areaName2')=='명단 관리'
        page.click('#close')
        page.click('#apps720')
        root=page.locator('#ledger720')
        # Exercise empty tables without affecting the volunteer ledger version.
        root.get_by_text('오류 관리',exact=True).click()
        root.get_by_text('등록된 자료가 없습니다.').wait_for()
        assert root.locator('tbody td').get_attribute('colspan')=='7'
        root.get_by_text('열·복원',exact=True).click()
        root.locator('.ledgerEditor input[type=checkbox]').nth(1).uncheck()
        root.get_by_text('표시할 열 확인').click()
        root.get_by_text('확정',exact=True).click()
        root.get_by_text('표시된 5열 CSV').wait_for()
        assert root.locator('tbody td').get_attribute('colspan')=='6'
        for label in ('메모','담당'):
            root.get_by_text('열·복원',exact=True).click()
            root.get_by_placeholder('추가할 항목 이름').fill(label)
            root.get_by_text('문자 열 추가').click()
            root.get_by_text('확정',exact=True).click()
            root.locator('thead').get_by_text(label,exact=True).wait_for()
        assert root.locator('tbody td').get_attribute('colspan')=='8'
        root.get_by_text('＋ 등록',exact=True).click()
        assert root.locator('.ledgerEditor label').filter(has_text='메모').locator('input').get_attribute('type')=='text'
        assert root.locator('.ledgerEditor label').filter(has_text='담당').locator('input').get_attribute('type')=='text'
        root.get_by_text('닫기',exact=True).click()
        root.get_by_text('봉사활동 관리',exact=True).click()
        root.get_by_text('표 가져오기').click()
        root.locator('textarea').fill('001\t도시락\t2026-12-03\t09:00\t90\t완료\n002\t활동\t2026-12-03\t10:30\t60\t취소')
        root.get_by_text('미리보기',exact=True).click()
        root.get_by_text('확정',exact=True).click()
        root.get_by_text('합계 90분 (1시간 30분)',exact=False).wait_for()
        assert root.locator('tbody tr').count()==2
        root.get_by_text('표 가져오기').click()
        root.locator('textarea').fill('new\t새 활동\t2026-12-04\t10:00\t20\t완료\n001\t도시락\t2026-12-03\t09:00\t90\t완료')
        root.get_by_text('미리보기',exact=True).click()
        page.wait_for_function("document.querySelector('#error')?.textContent.includes('데이터 2행: 기존 기록과')")
        assert '도시락' not in page.locator('#error').inner_text()
        assert root.locator('tbody tr').count()==2
        root.get_by_text('합계 90분',exact=False).click()
        assert root.locator('tbody tr').count()==1
        root.get_by_text('업무로 저장',exact=True).click()
        card=page.locator('#cardDetail')
        card.get_by_text('최신 관리대장 열기',exact=False).wait_for()
        assert '도시락' not in card.inner_text() and '미배정' in card.inner_text()
        card.get_by_text('최신 관리대장 열기',exact=False).click()
        root.get_by_text('업무 열기',exact=True).wait_for()
        root.get_by_text('합계 90분',exact=False).click()
        def download(label):
            with page.expect_download() as d:
                root.get_by_text(label,exact=True).click()
            with open(d.value.path(),encoding='utf-8-sig',newline='') as f:
                return list(csv.reader(f))
        assert len(download('표시된 6열 CSV'))==2
        root.get_by_text('열·복원',exact=True).click()
        root.locator('.ledgerEditor input[type=checkbox]').nth(1).uncheck()
        root.get_by_text('표시할 열 확인').click()
        root.get_by_text('확정',exact=True).click()
        limited=download('표시된 5열 CSV')
        assert len(limited)==3 and all(len(r)==5 for r in limited)
        assert '프로그램' not in limited[0] and '도시락' not in str(limited)
        for confirm in (False,True):
            root.get_by_text('열·복원',exact=True).click()
            root.get_by_text('숨긴 열 포함 전체 6열 CSV').click()
            assert '프로그램' in root.locator('.ledgerEditor p').inner_text()
            if not confirm:
                root.get_by_text('취소',exact=True).first.click()
            else:
                full=download('전체 6열 내보내기')
                assert full[0][1]=='프로그램' and '도시락' in [r[1] for r in full[1:]]
        root.get_by_text('대장 백업·복원',exact=True).click()
        secret=secrets.token_hex(12)
        root.locator('input[type=password]').fill(secret)
        with page.expect_download() as archive:
            root.get_by_text('전체 백업 저장',exact=True).click()
        assert archive.value.suggested_filename.endswith('.stledger')
        archive_path=archive.value.path()
        assert '도시락'.encode() not in archive_path.read_bytes()
        with tempfile.TemporaryDirectory() as dest:
            receiver=subprocess.Popen(['node','--input-type=module','-e',server.replace('39178','39179')],
                stdin=subprocess.PIPE,stdout=subprocess.PIPE,env=dict(os.environ,HOME=dest,USERPROFILE=dest,UI_TOKEN=secrets.token_hex(32)))
            try:
                assert receiver.stdout.readline().strip()==b'ready'
                target=browser.new_page()
                target.set_default_timeout(10000)
                target.on('pageerror', lambda error: errors.append(str(error)))
                target.add_init_script("localStorage.personalStarted='yes'")
                receiver.stdin.write(b'issue');receiver.stdin.flush()
                target.goto('http://127.0.0.1:39179/choose.html#launch='+receiver.stdout.readline().decode().strip())
                target.locator('#choices button').nth(1).click()
                target.wait_for_selector('.zoneLabel')
                target.click('#apps720')
                view=target.locator('#ledger720')
                for attempt in range(2):
                    view.get_by_text('대장 백업·복원',exact=True).click()
                    view.locator('input[type=password]').fill(secret)
                    view.locator('input[type=file]').set_input_files(archive_path)
                    if attempt==0:
                        view.get_by_text('복원 확정',exact=True).click()
                        view.get_by_text('관리대장 복원 완료').wait_for()
                        assert view.locator('tbody tr').count()==2
                        view.get_by_text('표시된 5열 CSV').wait_for()
                        view.get_by_text('업무 열기',exact=True).wait_for()
                    else:
                        view.get_by_text('이미 복원한 백업입니다.').wait_for()
                target.close()
                print('PASS backup download, fresh profile restore, hidden columns, card link and duplicate import')
            finally:
                receiver.terminate()
                receiver.wait()
        for width in [320,390,768,960,1280,1920]:
            page.set_viewport_size(dict(width=width,height=810))
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.click('#close')
        page.reload()
        page.wait_for_selector('.zoneLabel')
        page.click('#apps720')
        root.get_by_text('합계 90분',exact=False).wait_for()
        root.get_by_text('업무 열기',exact=True).click()
        card.get_by_text('최신 관리대장 열기 · 카드 기준 2차',exact=True).wait_for()
        assert not errors,errors
        print('PASS summary, department preview, ledger paste, confirmation, evidence, filtered and hidden-column CSV, six widths and reload')
        browser.close()
    except Exception:
        print(errors,page.locator('#modal').inner_text()[:300] if page else 'browser startup failed')
        raise
    finally:
        proc.terminate()
        proc.wait()
