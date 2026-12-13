"""Exercise the synthetic demo in Chromium. Requires Python Playwright and a production build."""
import os
import re
import shutil
import subprocess
import time
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
port = os.getenv("PALLI_TEST_PORT", "3829")
base = "http://127.0.0.1:" + port
server = subprocess.Popen([str(root / "node_modules/.bin/next"), "start", "-H", "127.0.0.1", "-p", port],
                          cwd=root, stdout=subprocess.DEVNULL)
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def exercise(page):
    # A Sunday in the demo calendar gives the teacher a blank register.
    page.clock.set_fixed_time(datetime(2026, 12, 13, 5, tzinfo=timezone.utc))
    counts = []
    page.on("pageerror", lambda error: counts.append(str(error)))
    page.set_default_timeout(10000)
    page.goto(base)
    def button(name):
        return page.get_by_role("button", name=name, exact=True)
    def login(role):
        page.get_by_role("button", name=re.compile("^" + role + r"\b")).click()
        page.locator("#main h1").first.wait_for()
    def route(path):
        if not page.locator('a[href="' + path + '"]:visible').count():
            button("Open menu").click()
        page.locator('a[href="' + path + '"]:visible').first.click()
        page.wait_for_url("**" + path)
    def logout():
        if not button("Sign out").is_visible():
            button("Open menu").click()
        button("Sign out").click()
        expect(page.get_by_role("heading", name="Choose your workspace")).to_be_visible()
    def layout(tag):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), tag
        if os.getenv("PALLI_SCREEN_DIR"):
            dest = Path(os.environ["PALLI_SCREEN_DIR"])
            dest.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(dest / (tag + ".png")))
        if os.getenv("PALLI_AXE"):
            page.add_script_tag(path=os.environ["PALLI_AXE"])
            issues = page.evaluate("""async () => (await axe.run(document, {runOnly: {type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}})).violations.map(v => [v.id,v.nodes.map(n=>n.target).slice(0,4)])""")
            print("Accessibility", tag, issues, flush=True)
    width = page.viewport_size["width"]
    page.get_by_role("button", name=re.compile("^Principal")).wait_for()
    layout("login-" + str(width))
    login("Parent")
    route("/leave")
    button("Request leave").click()
    expect(page.get_by_text("Request submitted for review.")).to_be_visible()
    expect(page.get_by_text("Pending", exact=True).last).to_be_visible()
    layout("leave-" + str(width))
    logout()
    login("Teacher")
    route("/leave")
    button("Approve").click()
    button("Confirm").click()
    expect(page.get_by_text("No requests in this view")).to_be_visible()
    route("/attendance")
    expect(page.get_by_text("Approved leave", exact=True)).to_be_visible()
    page.get_by_role("button", name=re.compile("^Absent —")).first.click()
    if button("Mark the rest present").first.is_visible():
        button("Mark the rest present").first.click()
    button("Review attendance").click()
    button("Submit attendance").click()
    expect(page.get_by_text(re.compile("Attendance submitted")).last).to_be_visible()
    route("/homework")
    page.get_by_label("Title", exact=True).fill("Measure a classroom")
    page.locator("textarea").fill("Measure two sides and write the perimeter.")
    button("Assign homework").click()
    expect(page.get_by_role("heading", name="Measure a classroom")).to_be_visible()
    logout()
    login("Student")
    expect(page.get_by_role("heading", name="Measure a classroom")).to_be_visible()
    report = page.locator('a[href^="/report-card/"]').first
    report.click()
    expect(page.get_by_text("Progress Report", exact=False).first).to_be_visible()
    page.goto(base + "/fees")
    page.wait_for_url("**/parent")
    logout()
    login("Office Admin")
    route("/students")
    button("Admit student").click()
    dialog = page.get_by_role("dialog")
    dialog.locator('select[name="section"]').select_option(index=1)
    for name,value in {"admission":"TNTEST001","pupil":"Sample Learner","birth_date":"2015-01-01",
                       "guardian":"Sample Guardian","phone":"9000000000"}.items():
        dialog.locator('[name="' + name + '"]').fill(value)
    dialog.get_by_role("button", name="Save admission").click()
    expect(page.get_by_role("heading", name="Sample Learner")).to_be_visible()
    route("/fees")
    page.get_by_role("searchbox").fill("TNTEST001") if page.get_by_role("searchbox").count() else page.locator('#main input[type="text"],#main input[type="search"]').first.fill("TNTEST001")
    row = page.locator("tr:visible,li:visible").filter(has_text="TNTEST001").filter(has_text="Sample Learner").last
    row.get_by_role("button", name="Record payment").click()
    page.locator("#pay-amount").fill("100")
    page.get_by_role("dialog").get_by_role("button",name="Save",exact=True).click()
    expect(page.get_by_role("dialog")).to_have_count(0)
    page.get_by_role("button",name=re.compile("Receipt",re.I)).first.click()
    expect(page.get_by_text("₹100",exact=True).last).to_be_visible()
    page.get_by_role("dialog").get_by_role("button",name="Close",exact=True).last.click()
    logout()
    login("Correspondent")
    route("/accounts")
    page.get_by_role("button", name="Request reset").first.click()
    button("Confirm").click()
    expect(page.get_by_text("Demo reset preview. No email was sent.")).to_be_visible()
    logout()
    login("Principal")
    layout("dashboard-" + str(width))
    route("/exams")
    expect(page.locator("#main input").first).to_be_visible()
    assert not counts, counts
    print("Passed six roles at", width, flush=True)


try:
    for _ in range(100):
        try:
            with opener.open(base, timeout=2):
                break
        except OSError:
            time.sleep(0.2)
    with sync_playwright() as p:
        chromium = os.getenv("CHROMIUM_PATH") or shutil.which("chromium")
        browser = p.chromium.launch(executable_path=chromium, args=["--no-sandbox","--disable-dev-shm-usage"])
        for width in [1280, 390]:
            ctx = browser.new_context(viewport={"width":width,"height":850}, timezone_id="Asia/Kolkata",
                                      reduced_motion="reduce")
            exercise(ctx.new_page())
            ctx.close()
        browser.close()
finally:
    server.terminate()
    server.wait(timeout=10)
