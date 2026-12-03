# Testing SQLVerse

## Recorded run

Verified on December 3, 2026 with Node.js 24.21.0, npm 11.19.0, and Chrome 158.0.8127.91 on Windows.

| Check | Result |
| --- | --- |
| Clean install from the lockfile with `npm ci` | Passed using the local npm cache |
| `npm test` | 16 passed, 0 failed |
| `npm run build` | Passed |
| `npm run test:browser` against the production build | 23 passed, 0 failed |

The build and tests ran locally. The production browser tests confirmed three successful same-origin database asset responses, including both WASM files with the WASM MIME type.

## Run the checks

```sh
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Playwright serves `dist` on loopback and uses a fresh browser context for each test. You can set `SQLVERSE_CHROME_PATH` to use an installed Chromium or Chrome executable. That skips the Playwright browser download.

## Coverage

| Area | Checks |
| --- | --- |
| Engine and dataset | Shared initialization, retry, real browser metadata, primary and foreign keys, deterministic sample values, error recovery |
| SQL execution | SELECT, WHERE, ORDER BY, GROUP BY, JOIN, subqueries, CTEs, window functions, all lesson examples and challenge references |
| SQL policy | Empty and oversized input, parse errors, missing tables and columns, unknown functions, conversion errors, nested restrictions, write and external resource rejection |
| Results | Sorting, pagination, row cap and stream cleanup, empty results, precise dates, booleans, integers and decimals, NULL and empty strings, CSV and JSON downloads |
| Editor and learning | Query tabs, reset and undo, keyboard execution, resizing, all lesson levels, explicit completion, challenge result shape and order, persistent progress |
| Local data and charts | History copy and reopen, deletion and bulk clearing, persisted settings, and bar, line, and pie charts |
| Production | Same-origin worker and WASM asset responses and MIME types, hash navigation, browser worker replacement, interrupted extension load and retry |

## Viewports and visual review

The browser suite checks that the page stays within the viewport at 1920 × 1080, 1600 × 900, 1366 × 768, 390 × 844, and 320 × 700. It verifies the desktop columns, mobile stacking, and Settings navigation.

The desktop screenshot was compared with the approved design. The main visual changes follow the actual application state and schema, including the empty learning bars on first launch, the department join in the editor, and navigation sized for smaller screens.

[Desktop screenshot](docs/screenshots/playground-desktop.png) · [Mobile screenshot](docs/screenshots/playground-mobile.png)
