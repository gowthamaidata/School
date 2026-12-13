"""Rendered motion checks. Run PORT=3270 python tests/motion.py against local demo data."""
import os
import shutil

from playwright.sync_api import expect, sync_playwright

BASE = 'http://localhost:' + str(int(os.getenv('PORT', '3000')))


def login(page, role):
    page.goto(BASE)
    page.get_by_text(role, exact=True).first.click()
    page.wait_for_selector('.workspace')


def button(page, text):
    return page.get_by_role('button', name=text, exact=True).first


def swipe(page, x, y, dx, dy):
    session = page.context.new_cdp_session(page)
    def send(kind, points):
        session.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': points})
    send('touchStart', [dict(x=x, y=y)])
    for i in range(1, 9):
        send('touchMove', [dict(x=x + dx*i/8, y=y + dy*i/8)])
        page.wait_for_timeout(18)
    send('touchEnd', [])
    session.detach()


def phone(page):
    login(page, 'Office Admin')
    menu = button(page, 'Open menu')
    drawer = page.locator('.rail-drawer')
    menu.tap()
    expect(drawer).to_be_visible()
    page.wait_for_timeout(450)
    swipe(page, 263, 555, -31, 0)
    page.wait_for_timeout(450)
    assert abs(drawer.bounding_box()['x']) < 1
    swipe(page, 265, 555, -196, 0)
    expect(drawer).to_have_count(0)
    page.locator('.quick-tabs a[href="/students"]').tap()
    admit = button(page, 'Admit student')
    admit.tap()
    grip = page.locator('[data-grip]')
    expect(grip).to_be_visible()
    page.wait_for_timeout(450)
    rect = grip.bounding_box()
    swipe(page, 187, rect['y']+10, 0, 345)
    expect(grip).to_have_count(0)
    expect(admit).to_be_focused()
    admit.tap()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).to_have_count(0)
    menu.tap()
    page.keyboard.press('Escape')
    expect(drawer).to_have_count(0)
    print('PASS touch drag return, swipe dismiss, focus and interrupted entry', flush=True)


def desktop(page):
    login(page, 'Principal')
    page.wait_for_selector('#classes')
    switch = page.locator('.app-header button[aria-expanded]:not([aria-haspopup])')
    for _ in range(4):
        switch.evaluate('(el) => el.click()')
        page.wait_for_timeout(65)
    page.wait_for_timeout(500)
    expect(switch).to_have_attribute('aria-expanded', 'true')
    rail = page.locator('.rail-surface').bounding_box()
    assert abs(rail['width'] - 256) < 1
    assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
    page.keyboard.press('Control+k')
    expect(page.get_by_role('dialog').get_by_role('combobox')).to_be_focused()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).to_have_count(0)
    page.locator('.rail-desktop a[href="/fees"]').click()
    page.get_by_role('tab', name='Pending').click()
    expect(page.locator('[aria-selected=true] .selection-fill')).to_have_count(1)
    page.get_by_role('tab').first.click()
    page.wait_for_timeout(400)
    tab = page.locator('[role=tab][aria-selected=true]')
    assert abs(tab.bounding_box()['x'] - tab.locator('.selection-fill').bounding_box()['x']) < 1
    page.locator('.rail-desktop a[href="/students"]').click()
    button(page, 'Admit student').click()
    page.keyboard.press('Escape')
    expect(page.get_by_role('dialog')).to_have_count(0)
    print('PASS rapid reversals, keyboard palette, shared active filter and modal', flush=True)


def reduced(page):
    login(page, 'Principal')
    page.wait_for_selector('#classes')
    for mode in ('reduce', 'off'):
        page.emulate_media(reduced_motion='reduce' if mode == 'reduce' else 'no-preference')
        if mode == 'off':
            page.locator('a[href="/settings"]').click()
            page.get_by_role('checkbox', name='Interface animations').uncheck()
            expect(page.locator('html')).to_have_attribute('data-motion', 'off')
        button(page, 'Open menu').click()
        drawer = page.locator('.rail-drawer')
        expect(drawer).to_be_visible()
        assert drawer.evaluate('el => getComputedStyle(el).transform === "none" || el.getBoundingClientRect().x === 0')
        assert page.evaluate('document.getAnimations().filter(a=>a.playState==="running").length') == 0
        page.keyboard.press('Escape')
        expect(drawer).to_have_count(0)
    print('PASS system and app reduced motion', flush=True)


if __name__ == '__main__':
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for test in (phone, desktop, reduced):
            mobile = test != desktop
            page = browser.new_page(viewport=dict(width=390 if mobile else 1440, height=844 if mobile else 900),
                                    has_touch=mobile, service_workers='block')
            page.set_default_timeout(6500)
            page.on('pageerror', lambda exc: errors.append(str(exc)))
            page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
            try:
                test(page)
            finally:
                page.close()
        browser.close()
    assert not errors, errors
