"""Desktop smoke test for the actual offline HTML. Uses fresh, isolated Chromium profiles."""
import json
import os
import shutil
from tempfile import TemporaryDirectory
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import subprocess
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = next((ROOT / "public/downloads").glob("*.html"))
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else None


def exercise(browser, url):
    errors = []
    page = browser.new_page(viewport={"width": 1440, "height": 768})
    page.set_default_timeout(18000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url)
    def hit(text, exact=True):
        page.get_by_text(text, exact=exact).filter(visible=True).first.click()

    def shot(name):
        if OUT:
            OUT.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=OUT / f"{name}.png")

    def width():
        return page.locator('main').evaluate("el=>el.clientWidth")

    hit('详情')
    page.get_by_label('关闭抽屉').first.click()
    for w in [1440, 1536, 1599, 1600, 1920, 2560]:
        page.set_viewport_size({"width": w, "height": 768 if w <= 1600 else 1080})
        page.wait_for_timeout(250)
        assert page.locator('.today-layout').evaluate("el=>getComputedStyle(el).gridTemplateColumns.split(' ').length") == 2
        before = width()
        hit('详情')
        page.wait_for_timeout(250)
        assert before - width() == (460 if w >= 1600 else 0), (w, before, width())
        page.get_by_label('关闭抽屉').first.click()
    page.set_viewport_size({"width": 1440, "height": 768})
    hit('详情')
    handle = page.get_by_role('separator', name='调整详情抽屉宽度')
    handle.press('ArrowLeft')
    assert handle.get_attribute('aria-valuenow') == '470'
    page.get_by_label('全屏放大抽屉').click()
    assert page.locator('#work-item-drawer').bounding_box()['width'] == 1440
    page.get_by_label('还原抽屉').click()
    page.keyboard.press('Escape')
    page.wait_for_timeout(350)
    page.reload()
    hit('详情')
    assert handle.get_attribute('aria-valuenow') == '470'
    page.get_by_label('关闭抽屉').first.click()
    print('drawer breakpoints, resize, fullscreen and reload passed')

    # Generated in-memory fixtures, with no dependence on personal files or extra PDFs.
    png = page.screenshot()
    pdf = page.pdf()
    hit('详情')
    hit('附件 (0)')
    page.locator('#work-item-drawer input[type=file][multiple]').set_input_files([
        {'name': 'before.png', 'mimeType': 'image/png', 'buffer': png},
        {'name': 'after.png', 'mimeType': 'image/png', 'buffer': png},
        {'name': 'workbench.pdf', 'mimeType': 'application/pdf', 'buffer': pdf},
    ])
    hit('before.png')
    viewer = page.get_by_role('dialog', name='离线文档全屏预览')
    viewer.get_by_text('双图对比').click()
    images = viewer.locator('img')
    images.nth(1).wait_for()
    page.keyboard.press('Control+k')
    assert not page.get_by_label('关闭命令面板').count()
    viewer.get_by_text('50%', exact=True).last.click()
    assert images.first.bounding_box()['width'] == 720
    viewer.get_by_label('下一个附件').click()
    viewer.locator('img[alt="after.png"]').first.wait_for()
    page.keyboard.press('Escape')
    viewer.wait_for(state='hidden')
    hit('workbench.pdf')
    frame = viewer.locator('iframe')
    frame.wait_for()
    assert frame.get_attribute('src').startswith('blob:')
    page.keyboard.press('Escape')
    viewer.wait_for(state='hidden')
    page.get_by_label('移除附件 workbench.pdf').click()
    page.get_by_role('dialog', name='移除附件？').get_by_text('取消', exact=True).click()
    page.get_by_label('移除附件 workbench.pdf').click()
    hit('确认移除')
    page.get_by_text('附件 (2)', exact=True).wait_for()
    page.get_by_label('关闭抽屉').first.click()
    print('attachment upload, fullscreen shortcuts, comparison, PDF and deletion passed')

    warnings = page.get_by_label('节点预警').locator('button')
    warnings.nth(1).click()
    step = page.locator('[aria-current=step]:visible')
    assert '详细设计' in step.inner_text(), step.inner_text()
    page.locator('.gate-current [data-vmodel-all]').click()
    hit('查看全景')
    hit('今天')
    warnings.nth(1).click()
    assert '详细设计' in step.inner_text()
    assert '显示全部' in page.locator('.gate-current [data-vmodel-all]').inner_text()
    shot('gate-jump')
    hit('今天')
    warnings.first.click()
    assert '板级调试' in step.inner_text()
    print('gate jump, returning from panorama and project switching passed')

    hit('ECR 变更', False)
    hit('完整矩阵')
    cells = page.locator('[data-impact]:visible')
    assert cells.count() == 300
    cells.nth(34).hover()
    shot('heatmap')
    cells.nth(34).press('ArrowDown')
    assert cells.nth(49).evaluate("el=>document.activeElement===el")
    page.keyboard.press('Escape')
    hit('编辑 ECR 规则')
    hit('交付物与矩阵', False)
    cell = page.locator('select[data-impact]').first
    new_value = str((int(cell.input_value()) + 1) % 3)
    cell.press(new_value)
    assert cell.input_value() == new_value
    hit('保存规则')
    hit('编辑 ECR 规则')
    hit('交付物与矩阵', False)
    assert cell.input_value() == new_value
    print('heatmap, matrix keyboard controls and save passed')
    page.keyboard.press('Escape')
    hit('知识库')
    page.get_by_label('搜索知识库').fill('no-record-matches-this-v29')
    tabs = page.get_by_role('tablist', name='知识库子分类')
    assert tabs.inner_text().count('(0') == 4
    hit('清除筛选')
    assert page.get_by_label('搜索知识库').input_value() == ''
    assert tabs.inner_text().count('(0') == 0
    print('knowledge search counts and reset passed')
    page.context.close()

    seed = subprocess.check_output([
        'node', '--import', 'tsx', '--input-type=module', '-e',
        """import {createDemoSeedData} from './src/data/demoSeed.ts';
        const data=createDemoSeedData(), now=new Date(Date.now()-60000).toISOString();
        const item=data.workItems.find(i=>!i.waitingOn && !i.commitment && i.status!=='已完成');
        item.reminders=['normal','important','urgent'].map(level=>({
          id:'smoke-'+level, triggerAt:now, createdAt:now, status:'scheduled', level
        }));
        console.log(JSON.stringify(data));"""
    ], cwd=ROOT)
    page = browser.new_page(viewport={"width": 1440, "height": 768})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script('window.__ECU_V26_PRELOAD__=' + json.dumps(json.loads(seed)))
    page.goto(url)
    page.get_by_text('去处置', exact=True).wait_for()
    assert not page.locator('[role=dialog]:visible').count()
    shot('urgent')
    hit('去处置')
    shot('reminders')
    hit('+15分')
    hit('已处理')
    page.keyboard.press('Escape')
    page.get_by_label('提醒中心，1 条待处理').first.click()
    page.get_by_text('普通 ·', exact=False).first.wait_for()
    hit('已处理')
    page.keyboard.press('Escape')
    page.get_by_label('提醒中心', exact=True).first.wait_for()
    assert not errors, errors
    print('three levels, snooze and ordinary acknowledgement passed')
    page.context.close()


if __name__ == '__main__':
    with TemporaryDirectory() as folder, sync_playwright() as p:
        shutil.copyfile(HTML, Path(folder) / 'index.html')
        handler = partial(SimpleHTTPRequestHandler, directory=folder)
        with ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            chromium = p.chromium.launch(executable_path=os.environ.get('CHROMIUM', shutil.which('chromium')))
            try:
                exercise(chromium, f'http://127.0.0.1:{server.server_port}/')
            finally:
                chromium.close()
                server.shutdown()
