"""Run with python tests/browser.py against a local demo build on port 3000.

Set PALLI_MOTION=on to exercise the same workflows with animations enabled.
Requires Python Playwright and Chromium. All writes use disposable browser
contexts. Never run these workflows against a school database.
"""
import os
import re
import shutil
from datetime import datetime, timezone

from playwright.sync_api import expect, sync_playwright

BASE = 'http://localhost:' + str(int(os.getenv('PORT', '3000')))
HOMES = {
    'Principal': 'dashboard', 'Correspondent': 'dashboard',
    'Office Admin': 'dashboard', 'Teacher': 'attendance',
    'Student': 'parent', 'Parent': 'parent'
}
WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920]


def button(p, name):
    return p.get_by_role('button', name=name, exact=True).first


def nav(p, path):
    p.locator(f'a[href="/{path}"]:visible').first.click()
    p.wait_for_url(f'**/{path}')


def widths(p):
    for w in WIDTHS:
        p.set_viewport_size({'width': w, 'height': 812 if w < 768 else 900})
        p.evaluate('() => document.fonts.ready')
        # Wait for the resized layout to settle, including the collapsing desktop rail.
        p.wait_for_function('document.documentElement.scrollWidth <= innerWidth', timeout=2000)
    p.set_viewport_size({'width': 1440, 'height': 900})


def settings(p):
    nav(p, 'settings')
    p.get_by_role('checkbox', name='Interface animations').uncheck()
    expect(p.locator('html')).to_have_attribute('data-motion', 'off')
    button(p, 'Dark').click()
    expect(p.locator('html')).to_have_class(re.compile(r'\bdark\b'))
    p.locator('header').get_by_text('தமிழ்', exact=True).first.click()
    expect(p.locator('html')).to_have_attribute('lang', 'ta')
    p.reload()
    expect(p.locator('html')).to_have_attribute('data-motion', 'off')
    expect(p.locator('html')).to_have_attribute('lang', 'ta')
    expect(p.locator('html')).to_have_class(re.compile(r'\bdark\b'))
    expect(p.locator('main')).to_contain_text(re.compile('[அ-ஹ]'))
    widths(p)
    button(p, 'Switch to English').click()
    button(p, 'Light').click()
    expect(p.locator('html')).to_have_attribute('lang', 'en')
    p.get_by_role('checkbox', name='Interface animations').check()
    expect(p.locator('html')).to_have_attribute('data-motion', 'on')


def announcements(p):
    nav(p, 'communication')
    review = button(p, 'Review and publish')
    expect(review).to_be_disabled()
    p.locator('main input[placeholder^="e.g."]').fill('Demo reading day')
    p.locator('main textarea').fill('Bring one book for reading day.')
    p.locator('main select').first.select_option(index=1)
    review.click()
    expect(p.get_by_role('dialog')).to_contain_text('Demo reading day')
    button(p, 'Publish').click()
    expect(p.get_by_role('heading', name='Demo reading day')).to_be_visible()


def finance(p):
    nav(p, 'fees')
    for width in (320, 375, 430):
        p.set_viewport_size(dict(width=width, height=800))
        filters = p.locator('main select')
        expect(filters.first).to_be_visible()
        assert min(filters.nth(i).bounding_box()['width'] for i in (0, 1)) >= 128
        p.wait_for_function('document.documentElement.scrollWidth <= innerWidth', timeout=2000)
    p.set_viewport_size(dict(width=1440, height=900))
    pay = button(p, 'Record payment')
    identifier = re.search(r'TN\d+', pay.locator('xpath=ancestor::tr').inner_text()).group()
    pay.click()
    amount = p.locator('#pay-amount')
    outstanding = float(amount.input_value())
    amount.fill(str(outstanding + 1))
    button(p, 'Save').click()
    expect(p.get_by_text(re.compile('Cannot exceed'))).to_be_visible()
    amount.fill('10')
    button(p, 'Save').click()
    expect(p.get_by_text(re.compile('^Saved.*10'))).to_be_visible()
    row = p.get_by_role('row').filter(has_text=identifier)
    row.get_by_role('button', name=re.compile('^Receipt')).click()
    expect(p.get_by_role('dialog')).to_contain_text('P-1')
    expect(p.get_by_role('dialog')).to_contain_text('₹10')
    expect(button(p, 'Print')).to_be_visible()
    p.emulate_media(media='print')
    expect(p.locator('.print-area')).to_be_visible()
    expect(p.locator('.print-area')).to_contain_text('This payment')
    expect(p.locator('.print-area')).to_contain_text('₹10')
    expect(button(p, 'Print')).not_to_be_visible()
    expect(p.locator('.workspace')).not_to_be_visible()
    p.emulate_media(media='screen')
    button(p.get_by_role('dialog'), 'Close').click()
    row.get_by_role('button', name='Record payment').click()
    expect(amount).to_have_value(str(int(outstanding - 10)))
    p.keyboard.press('Escape')
    expect(p.get_by_role('dialog')).to_have_count(0)


def admission(p):
    nav(p, 'students')
    query = p.get_by_role('searchbox').first
    query.fill('TN200001')
    expect(p.locator('main')).to_contain_text('Naveen')
    expect(p.locator('main')).not_to_contain_text('TN200002')
    query.fill('ZZZ-NOT-FOUND')
    expect(p.locator('main')).not_to_contain_text('TN200001')
    button(p, 'Admit student').click()
    p.locator('select[name=section]').select_option(index=1)
    for key, value in dict(admission='QA777', pupil='Demo Pupil', birth_date='2019-01-01',
                           guardian='Demo Guardian', phone='9000000000').items():
        p.locator(f'input[name="{key}"]').fill(value)
    button(p, 'Save admission').click()
    p.wait_for_url('**/students/*')
    expect(p.locator('main')).to_contain_text('QA777')
    expect(p.locator('main')).to_contain_text('Demo Pupil')
    p.keyboard.press('Control+k')
    search = p.get_by_role('dialog').get_by_role('combobox')
    expect(search).to_be_focused()
    search.fill('TN200001')
    expect(p.get_by_role('option', name=re.compile('Naveen'))).to_be_visible()
    search.press('Enter')
    expect(p.locator('main')).to_contain_text('TN200001')
    button(p, 'Sign out').click()
    p.get_by_text('Principal', exact=True).first.click()
    p.wait_for_url('**/dashboard')
    nav(p, 'attendance')
    expect(p.locator('main')).to_contain_text('Previously saved')
    button(p, 'Mark the rest present').click()
    button(p, 'Review attendance').click()
    expect(p.get_by_role('dialog')).to_contain_text('Demo Pupil')
    button(p, 'Save corrections').click()
    expect(p.get_by_text(re.compile('Attendance submitted'))).to_be_visible()


def teaching(p):
    expect(p.get_by_text(re.compile('Already marked today'))).to_be_visible()
    expect(button(p, 'Review attendance')).to_have_count(0)
    group = p.get_by_role('group', name=re.compile('^Status')).first
    correction = group.locator('button[aria-pressed="false"]').first
    label = correction.get_attribute('aria-label')
    correction.click()
    button(p, 'Review attendance').click()
    button(p, 'Save corrections').click()
    expect(p.get_by_text(re.compile('Attendance submitted'))).to_be_visible()
    expect(button(p, 'Review attendance')).to_have_count(0)
    expect(group.get_by_role('button', name=label)).to_have_attribute('aria-pressed', 'true')
    nav(p, 'homework')
    p.locator('main input[maxlength="90"]').fill('Read chapter three')
    p.locator('main textarea').fill('Write down three new words.')
    button(p, 'Assign homework').click()
    expect(p.get_by_text('Read chapter three', exact=True).first).to_be_visible()
    nav(p, 'exams')
    mark = p.locator('input[aria-label^="Marks"]').first
    before = mark.input_value()
    mark.fill('999')
    button(p, 'Save').click()
    expect(p.get_by_text(re.compile('Enter valid marks or AB'))).to_be_visible()
    mark.fill('37' if before != '37' else '38')
    button(p, 'Save').click()
    expect(p.get_by_text(re.compile('^Saved'))).to_be_visible()


def run(p, role):
    # A weekday in the fixture year guarantees both submitted and empty registers.
    p.clock.set_fixed_time(datetime(2026, 12, 11, 5, tzinfo=timezone.utc))
    p.goto(BASE, wait_until='domcontentloaded')
    expect(p.get_by_text('Demo school', exact=True)).to_be_visible()
    p.get_by_text(role, exact=True).first.click()
    p.wait_for_url(BASE + '/' + HOMES[role])
    p.wait_for_function("!!sessionStorage.getItem('palli.demo.actor')")
    expect(p.locator('main')).to_contain_text(re.compile(r'\d'))
    widths(p)
    if role == 'Principal':
        dates = p.locator('#classes select').first
        dates.select_option(index=1)
        expect(p.locator('#classes')).to_contain_text('Based on the current roster')
        expect(p.locator('#classes a')).to_have_count(0)
        dates.select_option(index=0)
        expect(p.locator('#classes a').first).to_be_visible()
        p.get_by_role('link', name=re.compile('Fee follow-up needed')).click()
        expect(p.get_by_role('tab', name='Pending')).to_have_attribute('aria-selected', 'true')
        nav(p, 'attendance')
        selector = p.locator('#attendance-section')
        selector.select_option(label=selector.locator('option', has_text='10-A').inner_text())
        button(p, 'Mark all present').click()
        button(p, 'Confirm').click()
        button(p, 'Review attendance').click()
        button(p, 'Submit attendance').click()
        expect(p.get_by_text(re.compile('Attendance submitted'))).to_be_visible()
        expect(button(p, 'Review attendance')).to_have_count(0)
        settings(p)
        announcements(p)
        for path in ('staff', 'leave', 'students'):
            nav(p, path)
            expect(p.get_by_role('heading', level=1)).to_be_visible()
    elif role == 'Correspondent':
        p.locator('main select').first.select_option(index=1)
        with p.expect_download() as pending:
            p.get_by_role('link', name='Download totals (CSV)').click()
        rows = pending.value.path().read_text(encoding='utf-8-sig').splitlines()
        assert len(rows) == 3 and '"1-A"' in rows[1] and '"1-B"' in rows[2]
        p.set_viewport_size(dict(width=360, height=800))
        button(p, 'Open menu').click()
        p.get_by_role('dialog').locator('a[href="/accounts"]').click()
        expect(p.get_by_role('dialog')).to_have_count(0)
        expect(p.locator('main')).to_contain_text('User accounts')
        p.set_viewport_size(dict(width=1440, height=900))
    elif role == 'Office Admin':
        finance(p)
        admission(p)
    elif role == 'Teacher':
        teaching(p)
    elif role == 'Student':
        expect(p.locator('main')).not_to_contain_text("Your child's homework")
        p.goto(BASE + '/fees')
        p.wait_for_url('**/parent')
        expect(p.locator('main')).to_contain_text('Naveen')
    else:
        child = p.get_by_role('combobox', name='Select child')
        child.select_option(index=1)
        expect(p.get_by_role('heading', name='Thamarai D')).to_be_visible()
        p.reload()
        expect(p.get_by_role('heading', name='Thamarai D')).to_be_visible()
        child.select_option(index=0)
        expect(p.get_by_role('heading', name='Naveen S')).to_be_visible()
        p.get_by_text('View report card', exact=True).first.click()
        p.wait_for_url('**/report-card/**')
        expect(p.locator('main')).to_contain_text('Naveen')
        nav(p, 'leave')
        button(p, 'Request leave').click()
        expect(p.get_by_text('Request submitted for review.')).to_be_visible()
        button(p, 'Sign out').click()
        p.get_by_text('Principal', exact=True).first.click()
        p.wait_for_url('**/dashboard')
        nav(p, 'leave')
        button(p, 'Approve').click()
        expect(p.get_by_role('dialog')).to_contain_text('Naveen')
        button(p, 'Confirm').click()
        expect(p.get_by_role('status').filter(has_text='Approved')).to_be_visible()
    button(p, 'Sign out').click()
    p.wait_for_url(BASE + '/')
    expect(p.get_by_text('Principal', exact=True).first).to_be_visible()
    assert not p.evaluate("sessionStorage.getItem('palli.demo.actor')")


if __name__ == '__main__':
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for role in HOMES:
            page = browser.new_page(viewport=dict(width=1440, height=900), reduced_motion='no-preference' if os.getenv('PALLI_MOTION') == 'on' else 'reduce')
            page.set_default_timeout(10000)
            page.on('pageerror', lambda exc: errors.append((role, str(exc))))
            page.on('console', lambda msg: errors.append((role, msg.text)) if msg.type == 'error' else None)
            page.on('response', lambda r: errors.append((role, r.url, r.status)) if r.status >= 400 else None)
            try:
                run(page, role)
                print('PASS', role, flush=True)
            except Exception as exc:
                print('FAIL', role, str(exc)[:500], flush=True)
                errors.append((role, str(exc)))
            finally:
                page.close()
        browser.close()
    if errors:
        raise AssertionError(errors)
