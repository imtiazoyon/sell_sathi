# SalesSathi modernization — Controller web stage 1 (development only)

Baseline: `afb7a1582d183607c3c6fd8adea8b0d99d9cda12`.
This branch is a staged migration, not the production website and not a completed rewrite.
The production deployment config is intentionally omitted from this branch. Do not deploy it.

## What's converted
- `src/worker/ai-usage.mts`: strict TypeScript telemetry boundary, compiled to existing worker module path.
- `src/worker/ai-instructions.mts`: strict TypeScript preferences validator, retaining the closed enum and no private data transfer.
- `src/ui/home-sales-chart.tsx`: React/TypeScript chart and typed calculation component; retains existing paid-date analytics, Bengali labels, filters, CSS and legacy controller navigation. Mount/unmount integrated with the existing dashboard.
- Existing JS compatibility outputs and site URLs stay unchanged in production. The React bundle is generated, not hand-edited.

## Build
Node.js 24 tested; `npm ci`, `npm run typecheck`, `npm run build:typed`, `npm run check:typed`.
Run `node tests/controller-home-sales-chart.mjs`, `node tests/controller-ai-usage-worker.mjs`, `node tests/controller-ai-instructions-worker.mjs`.
For the fixture browser test install compatible Playwright and PGlite tooling and use `MARKET_SOURCE` pointing to the stage-1 Market checkout and `COMMERCE_CHROMIUM` to Chromium, then run `node tests/controller-store-switch-browser.mjs`. Test data is entirely isolated.

## Next gates
Migrate source modules by feature, not bulk renames: shared state/session/auth, transport and RPC contracts; catalog/inventory and financial/order tools; remaining Controller Worker AI logic with mock-provider tests; Inbox, call lifecycle; then routes/screens into React with existing visual design and acceptance checks. Preserve account isolation, consent and no-payment/no-courier boundaries. Compare desktop and phone widths, test physical devices and real providers separately, and require explicit release approval.
