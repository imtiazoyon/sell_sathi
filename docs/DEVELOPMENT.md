# Development and maintenance

## Local tools

Use Node.js 24 or newer (see test dependencies below), browser ES modules, and
Chromium. Clone the Controller's `salessathi-web` branch and the independent
Market `main` branch next to it. Do not use production data or API keys in
fixtures.

```sh
npm install --no-save --ignore-scripts @electric-sql/pglite@0.6.4 playwright@1.49.1 @sparticuz/chromium@131.0.1
export MARKET_SOURCE=/absolute/path/to/Sell_sathi_E-commerce-
# Optional: use an existing Chromium binary instead of bundled test Chromium.
export COMMERCE_CHROMIUM=/absolute/path/to/chromium
export CHROMIUM_PATH="$COMMERCE_CHROMIUM"
```

Do not commit `node_modules`, generated browser/download files, credentials,
or test outputs. Runtime code remains independent from these test packages.

## Checks before a release

```sh
node scripts/validate-store-connectors.mjs
node --experimental-vm-modules tests/controller-module-graph.mjs
node tests/product-photos-unit.cjs
node tests/business-agent-unit.cjs
node tests/controller-restock.mjs
node tests/controller-owner-tools.mjs
node tests/controller-phase2-schema.mjs
node tests/controller-phase4-schema.mjs
node tests/market-control-local.mjs
node tests/controller-store-switch-browser.mjs
node tests/controller-inbox-browser.mjs
node tests/controller-backup-browser.mjs
node tests/controller-staff-browser.mjs
node tests/controller-ai-instructions-browser.mjs
node tests/controller-ai-usage-browser.mjs
node tests/controller-finance-browser.mjs
node tests/controller-restock-browser.mjs
node tests/controller-bulk-catalog-browser.mjs
node tests/controller-notifications-browser.mjs
node tests/controller-owner-tools-browser.mjs
node tests/chat-order-browser.mjs
```

Other feature tests are under `tests/`; run the relevant Worker/DB test in
addition to its browser test. These fixtures simulate authorized identities
and use local PostgreSQL WASM databases. Run from the repo root. Browser
fixtures intercept only known routes/assets, never send real customer
messages, charge money, connect social networks, or mutate live stores.
Browser fixture checks do not replace an approved physical phone test.

A release dry run uses the same Worker, assets and binding configuration:
```sh
npx wrangler@4.177.0 deploy --dry-run --outdir /tmp/salessathi-dry-run
```
Use the established Cloudflare Git-connected production branch. Dry-run is not
a deployment. Never publish without reviewing the selected diff and permission
to release the correct branch; never disable authentication or secret checks
to make a build pass.

## Database migrations

Controller baseline migration files are applied in this order **only to a
fresh local or intended uninitialized project**:

1. `backend/migrations/001_initial.sql`
2. `backend/migrations/001b_private_schema.sql`
3. `backend/migrations/002_authenticated_pilot_api.sql`
4. `backend/migrations/003_product_photos.sql`
5. `backend/migrations/004_business_agent.sql`
6. `backend/migrations/005_business_agent_cron.sql`
7. `backend/migrations/006_messenger_inbox_pilot.sql`

Follow `backend/README.md` and provider-specific requirements for the auth,
storage and cron functions/extensions. Live projects already have their own
migration state; check the migration history and review exact SQL before any
change. Controller integration features with Market-side RPCs have migrations
in the **Market repo**, not in this directory. Never apply a migration to the
wrong project's database. This reorganization changes no SQL.

## Troubleshooting

| Symptom | First inspect |
|---|---|
| Login loop, Back or refresh/logout behavior | Controller `session.js`, `auth-ui.js`, `router.js`; inspect safe session status, never paste tokens |
| Connected totals differ from storefront | Selected store and owner binding in market-control; then `features/catalog/market-products.js` |
| Incorrect pending/order/stock changes | Market RPC contract and relevant Market migrations; do not duplicate data in Controller |
| AI answers or latency incorrect | `worker/brain.mjs`, usage and instructions, provider limits and scheduled worker logs |
| Inbox channel, sender label, notification issue | `controller/inbox-views.js`, `features/inbox/`, embedded Market chat; verify role and thread isolation |
| Staff rights or backup error | `features/security/`, owner/staff RPC and permission tests |
| Missing JS/CSS after release | Confirm `web/` asset root and stable entry paths; compare release asset hashes and ensure all nested paths published |
| External social API unavailable | Check official app/channel approval status; do not treat demo/webhook tests as real provider permission |

Log only necessary non-sensitive diagnostic details. Keep test fixtures
isolated and use synthetic data, not real customer contact information.
