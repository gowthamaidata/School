"""Sample six sidebar and drawer changes against a local production demo build."""
import os
import shutil
import statistics

from playwright.sync_api import sync_playwright


BASE = 'http://localhost:' + str(int(os.getenv('PORT', '3000')))


def sample(browser, width, height):
    mobile = width < 500
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=mobile,
                            service_workers='block', reduced_motion='no-preference')
    page.goto(BASE, wait_until='networkidle')
    page.get_by_text('Principal', exact=True).first.click()
    page.wait_for_selector('#classes')
    page.wait_for_timeout(650)
    client = page.context.new_cdp_session(page)
    client.send('Performance.enable')

    def metrics():
        return {item['name']: item['value'] for item in client.send('Performance.getMetrics')['metrics']}

    before = metrics()
    data = page.evaluate("""async mobile => {
      const frames = [], longTasks = []
      const observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) longTasks.push(entry.duration)
      })
      observer.observe({type: 'longtask'})
      let last = 0, live = true
      function capture(now) {
        if (last) frames.push(now - last)
        last = now
        if (live) requestAnimationFrame(capture)
      }
      requestAnimationFrame(capture)
      for (let i = 0; i < 6; i++) {
        const target = mobile
          ? (i % 2 ? '.rail-drawer button' : 'button[aria-label="Open menu"]')
          : '.app-header button[aria-expanded]:not([aria-haspopup])'
        document.querySelector(target).click()
        await new Promise(resolve => setTimeout(resolve, 410))
      }
      live = false
      observer.disconnect()
      const scriptBytes = performance.getEntriesByType('resource')
        .filter(e => e.name.split('?')[0].endsWith('.js'))
        .reduce((sum, entry) => sum + entry.encodedBodySize, 0)
      return {frames, longTasks, scriptBytes}
    }""", mobile)
    after = metrics()
    frames = data.pop('frames')
    print(f'{width}×{height}', {
        'samples': len(frames),
        'median_ms': round(statistics.median(frames), 2),
        'p95_ms': round(sorted(frames)[int(len(frames) * .95)], 2),
        'over_33.5_ms': sum(frame > 33.5 for frame in frames),
        'layouts': after['LayoutCount'] - before['LayoutCount'],
        'layout_ms': round((after['LayoutDuration'] - before['LayoutDuration']) * 1000, 1),
        **data,
    })
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=shutil.which('chromium'))
        sample(chromium, 1440, 900)
        sample(chromium, 390, 844)
        chromium.close()
