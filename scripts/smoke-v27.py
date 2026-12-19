"""Run against the generated single-file app in a fresh browser context."""
import shutil
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / "public/downloads/ECU_硬件工程工作台_V26_离线单文件.html"


def exercise(page, base, migrate):
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda request: external.append(request.url[:100])
            if request.url.startswith("http") and not request.url.startswith(base) else None)
    page.set_default_timeout(6000)

    def hit(label):
        page.get_by_text(label, exact=True).filter(visible=True).first.click()

    def capture(title):
        field = page.get_by_label("极速录入或搜索")
        field.fill(title)
        field.press("Enter")

    page.goto(base + ("old.html" if migrate else ""))
    capture("验收任务27")
    page.wait_for_timeout(1000)
    page.goto(base)
    page.get_by_role("button", name="全部事项").first.click()
    page.get_by_label("搜索事项").fill("验收任务27")
    page.get_by_role("button", name="设为当前重点 验收任务27").click()
    page.get_by_text("当前重点", exact=True).wait_for()
    capture("快速录入27")
    hit("设为重点")
    page.get_by_text("快速录入27", exact=True).first.wait_for()
    page.get_by_text("撤销", exact=True).last.click()
    page.get_by_text("快速录入27", exact=True).first.wait_for(state="hidden")
    hit("项目")
    hit("V 模型门禁")
    stage = page.locator('nav[aria-label="检查阶段"] button').filter(has_text="板级调试")
    stage.click()
    third = page.locator(".gate-current [data-vmodel-check-id]").nth(2).bounding_box()
    assert third and third["y"] + third["height"] <= 768
    draft = page.locator('.gate-current input[placeholder*="新增门禁"]')
    hit("新增检查项")
    draft.fill("草稿验证")
    for _ in range(3):
        hit("下一阶段")
        hit("上一阶段")
    hit("查看全景")
    hit("返回检查")
    hit("成果")
    hit("项目")
    assert draft.input_value() == "草稿验证"
    main = page.locator("main").first
    assert main.evaluate("e=>e.scrollTop") == 0
    page.locator(".gate-current [data-vmodel-check-id] select").first.select_option("waiver")
    hit("确认记录")
    page.locator("input[name=basis]").fill("AP-277")
    page.locator("input[name=approver]").fill("验收人")
    hit("确认记录")
    hit("知识库")
    hit("流程与指南")
    hit("开始执行")
    page.locator("main input[type=checkbox]:visible").first.check()
    hit("下一步")
    page.wait_for_timeout(1000)
    page.reload()
    hit("知识库")
    hit("流程与指南")
    page.get_by_text("继续上次执行", exact=False).first.click()
    steps = page.get_by_label("执行步骤目录")
    assert "✓" in steps.locator("option").first.inner_text()
    assert steps.input_value() == "1"
    hit("项目")
    hit("V 模型门禁")
    stage.click()
    hit("显示全部")
    assert "AP-277" in page.locator(".gate-current").inner_text()
    for width in (1440, 1920, 2560):
        page.set_viewport_size({"width": width, "height": 844})
        page.wait_for_timeout(200)
        assert main.evaluate("e=>e.clientWidth >= e.scrollWidth"), width
    hit("今天")
    hit("暂停并切换")
    page.get_by_label("当前现场").fill("已测完第一组")
    page.get_by_label("回来第一步").fill("复测第二组")
    hit("保存并切换")
    page.get_by_role("button", name="恢复工作", exact=True).first.click()
    assert "复测第二组" in main.inner_text()
    page.keyboard.press("Control+k")
    finder = page.locator('[role="dialog"] input').first
    finder.fill("低温冷启动")
    page.get_by_role("button", name="经验", exact=False).filter(visible=True).last.click()
    main.get_by_role("heading", name="低温冷启动", exact=False).wait_for()
    page.get_by_text("历史问题 (",exact=False).filter(visible=True).first.click()
    page.get_by_label("搜索知识库").fill("测试筛选")
    hit("今天")
    hit("知识库")
    assert page.get_by_label("搜索知识库").input_value() == "测试筛选"
    assert not errors and not external, (errors, external)


if __name__ == "__main__":
    with TemporaryDirectory() as folder, sync_playwright() as playwright:
        shutil.copyfile(HTML, Path(folder) / "index.html")
        if len(sys.argv) > 1:
            shutil.copyfile(sys.argv[1], Path(folder) / "old.html")
        handler = partial(SimpleHTTPRequestHandler, directory=folder)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            Thread(target=server.serve_forever, daemon=True).start()
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
            try:
                tab = browser.new_page(viewport={"width": 1440, "height": 768})
                exercise(tab, f"http://127.0.0.1:{server.server_port}/", len(sys.argv) > 1)
                print("V28 smoke passed")
            finally:
                browser.close()
                server.shutdown()
