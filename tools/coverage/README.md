# Authored app coverage
Use Node 24. Run `npm ci --ignore-scripts --no-audit --no-fund`,
`npm ci --prefix tools/coverage --ignore-scripts --no-audit --no-fund`, then
`npm run coverage`. The report runs the original four Vitest suites and five
Node entry scenarios. It checks matching Istanbul source maps before merging
counters, and includes all four authored runtime modules. Build/preview tooling,
tests, declarations, and static assets are excluded. There is no coverage gate. Pass a new filename after `npm run coverage --` to save the detailed counters as JSON.

The entry tests use in-memory DOM, storage, and timers to invoke the actual
app callbacks. They check dialog state, keyboard guards, save/resume, and stale
bot timer cancellation. They do not verify real browser behavior, rendering,
physical input, or background-page scheduling.

## Optional instrumented Chromium check

With dependencies installed and Chromium available, run
`PRISM_COVERAGE_BROWSER=1 CHROMIUM_EXECUTABLE=/path/to/chromium npm run coverage`.
Omit the executable override when the pinned Playwright Chromium is installed.
The opt-in run starts an instrumented site on loopback, tests Draw Four
restoration, rematch cancellation, and recovery from corrupt or denied
storage. It joins browser and unit counters.
The standard CI job still runs only the original coverage suites.
