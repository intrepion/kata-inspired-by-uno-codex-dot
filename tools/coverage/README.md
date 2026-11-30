# Authored app coverage
Use Node 24. Run `npm ci --ignore-scripts --no-audit --no-fund`,
`npm ci --prefix tools/coverage --ignore-scripts --no-audit --no-fund`, then
`npm run coverage`. The report runs the original four Vitest suites and two
Node entry scenarios. It checks matching Istanbul source maps before merging
counters, and includes all four authored runtime modules. Build/preview tooling,
tests, declarations, and static assets are excluded. There is no coverage gate.

The entry tests use in-memory DOM, storage, and timers to invoke the actual
app callbacks. They check dialog state, keyboard guards, save/resume, and stale
bot timer cancellation. They do not verify real browser behavior, rendering,
physical input, or background-page scheduling.
