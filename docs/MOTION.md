# Palli motion system

## Audit and priorities

The 16 page entry points share the workspace, public entry and recovery, profile and report pages, and UI primitives. Navigation previously ran separate width and margin transitions behind a 210 ms class timer. The results were 72 layouts across six desktop toggles, compounded page and heading fades, instant sheet removal, a decorative drag grip, progress bars changing width for 700 ms, two competing press scales, and staff delays up to 385 ms. The keyboard palette, native selects, class and fee filters, print views, mobile attendance controls, and both motion preferences are preservation constraints.

1. Anchor the active destination, sidebar and mobile tab selection. Keep fixed controls outside layout transforms.
2. Give the drawer and sheets direct tracking, velocity-aware release, reversible movement and immediate keyboard access.
3. Keep data legible during changes. Move the highlight, chart and bars. Display exact amounts immediately.
4. Exercise all roles in the demo and compare rendered interaction traces with the original build.

## Vocabulary

| Interaction | Driver | Intent |
| --- | --- | --- |
| Press / return | CSS 90 / 160 ms | Pointer-only compression, never more than 2% |
| Page and menu | CSS 200 / 160 ms | Short travel from the opening edge, no list cascade |
| Navigation and selection | Motion spring 600 / 48 / 1 | Stiffness, damping, mass. Nearly critical damping for precise targeting |
| Moving surfaces | Motion spring 480 / 42 / 1 | Track the finger directly, use release velocity to detect flicks, settle quickly |
| Progress | CSS 280 ms | Left-anchored transform and exact text |
| Collection history | GSAP timeline | Coordinate the area, line and endpoint when first visible, keep axes and totals steady |

The shared CSS tokens live in globals.css and spring definitions in components/movement.tsx. Route changes never wait for an exit. Native mobile pickers belong to the OS. The app and system motion preferences independently disable movement. Avoid timing logic in data handlers, scaling text during relayout, and transforming ancestors of fixed controls. Keep sheets scrollable and constrain their drag surface to the handle.

## Rendered audit

The local Next.js production build ran with fictional demo records in headless Chromium 156 on Linux. Playwright exercised both motion settings across six roles. The workflow suite checks responsive widths from 320 to 1920, English and Tamil, both themes, command search, family isolation, attendance edits, admission, homework, marks, leave, finance and printable receipts. The additional smoke test covered all six roles at 1280 and 390 pixels. Lint, strict type checking, the production build and 13 local database tests passed.

The touch test sends real Chromium touch events to the drawer and sheet. The motion suite checks a short pull returning to rest, distance dismissal, Escape during entry, focus restoration, rapid sidebar reversals, the fee highlight, and both ways to disable motion. Visual inspection caught a wrapped dashboard option and horizontal overflow during a sidebar reversal. The payment-to-receipt test also caught a closing dialog remaining discoverable. The updated picker sizing, clipped projection area and immediate inert and accessibility states resolved these issues.

### Performance

Each sample used the principal dashboard, a fresh browser context, service workers blocked, a 650 ms settling period and six alternating sidebar or drawer clicks 410 ms apart. The frame interval is measured by requestAnimationFrame. Total layout time and count are Chromium DevTools metrics. Measurements include all frames in the sample window, including settled frames.

| Viewport | Build | 95th percentile interval | Layout events | Total layout time | Encoded script bodies seen |
| --- | --- | ---: | ---: | ---: | ---: |
| 1440 × 900 | 109278c | 16.8 ms | 72 | 150.6 ms | 314,817 B |
| 1440 × 900 | First final run | 16.7 ms | 159 | 40.4 ms | 404,994 B |
| 390 × 844 | 109278c | 16.7 ms | 6 | 2.7 ms | 314,817 B |
| 390 × 844 | First final run | 16.8 ms | 12 | 3.9 ms | 384,163 B |

Desktop layout events were more frequent and cheaper. The mobile sample increased total layout time by 1.2 ms across six clicks. Script traffic increased by about 90 kB on desktop and 69 kB on mobile, including prefetches. GSAP loads when collection history reaches the viewport. The chart is readable before GSAP loads. The line highlight, area wash and endpoint animation run once and can be interrupted. The data remains unchanged throughout.

Two repeat runs measured 57.3 and 48.0 ms of desktop layout time, and 4.2 and 3.9 ms on mobile. Both viewports stayed within 16.7–16.8 ms at the 95th percentile across all three samples. One desktop repeat recorded a 134 ms long task and one frame over 33.5 ms. The other two desktop runs and all mobile runs recorded no long tasks. The cause of that isolated stall is unconfirmed. This is a narrow browser benchmark. Physical Android and iOS devices, Safari, Firefox and real school accounts still need field testing. This audit uses DevTools measurements. No Motion+ Performance Doctor score was available.

### Reproduce

Run only against a local demo build with no school credentials. Use a separate terminal for the tests after starting the server.

```sh
npm run build
npm run start -- --port 3272
```

```sh
PORT=3272 python tests/browser.py
PORT=3272 PALLI_MOTION=on python tests/browser.py
PORT=3272 python tests/motion.py
PORT=3272 python tests/motion_performance.py
python tests/browser_smoke.py
```
