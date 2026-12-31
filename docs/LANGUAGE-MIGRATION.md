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

## Stage 3 (overall) — typed Controller provider boundaries
This is the second Controller Web slice and a descendant of Controller stage 1
(`e3080f0e3820d7e67eaa4aa9db21bfdbe2c58e6f`). Development only, no hosting deploy.

- `src/worker/contracts.mts` defines JSON narrowing, checked safe integers/UUIDs, and the typed JSON fetch contract shared by the Worker modules.
- `src/worker/shared-context.mts` strictly narrows the opt-in, same-customer structured context, allowed topic and public product IDs, Bengali product-query validation, and catalog field allowlist. No new memory fields or databases; existing searches, limits and redaction remain.
- `src/worker/voice-demo.mts` types the private/verified pilot, consent, route claim, provider token mint and public context; malformed shapes or unconfirmed claims fail closed. Presentation preferences use a closed enum lookup. Voice model, duration, provider token binding and public catalog behavior remain unchanged for valid requests.
- `src/worker/gemini-text-pilot.mts` and `gemini-fixture.mts` type the synthetic text-only pilot, validate tool turns and responses, retain opaque provider parts/thought signatures on replay, bound calls and restrict provider tool declarations. Legacy Brain has a narrow declaration for its fixture boundary; the actual remaining Brain implementation and router are not converted yet.
- Emitted modules remain at their existing `worker/*.mjs` paths, recompiled by the existing strict build. No real provider or data access used by tests.
- `tests/typed-provider-boundaries.mjs` exercises thought-signature replay, closed tool list, invalid responses, public context fields, private-query rejection and atomic voice-claim guard. Existing Worker route regressions and the actual Chromium synthetic Gemini fixture remain gates.
- Controller Home's fixture now includes disposable dated sample-paid orders for a connected synthetic store, with a returned, unpaid, undated and out-of-window example. The React chart is checked at 7/30/90 days, keyboard selection, visible bar widths and store isolation; the disconnected/empty state remains in the test. No changes to actual revenue, labels or payment-date semantics.

The remaining `worker/index.mjs` and `worker/brain.mjs`, other screens, and much of the old browser/native source remain to be migrated. A provider fixture is not actual Gemini service availability or handset audio verification.

## Stage 5 — Worker HTTP and schedule entrypoint

`src/worker/index.mts` now owns the strict TypeScript HTTP and scheduled
entrypoint. The emitted `worker/index.mjs` retains the existing runtime import
path. The interface declares bindings, limiter, FetchLike, and execution
context; unknown JSON returned by authentication/RPCs is narrowed before role,
scope, claim, or receipt checks. Native routes still default off, and the
synthetic-only Gemini test, independent project credentials, CORS, rate
limits, consent and routed voice lookup are retained. Malformed claims or
receipts cannot count as successes; only internally created route errors are
public. No provider, database, payment, deployment or feature-flag changes
are performed by these tests.

`brain.d.mts` is a temporary typed boundary to the **unchanged** JavaScript
business brain; `worker/brain.mjs` is the next conversion target.
`tests/typed-worker-routes.mjs` exercises native default-off, exact credential
routes, mocked pilot consent, malformed server responses and scheduler/owner
behavior in addition to the previous regression suites.

## Stage 6 — shared AI business brain

The actual shared policy implementation is now `src/worker/brain.mts`, with
the former temporary declaration removed. The emitted `worker/brain.mjs`
retains the public exports and the same import path. Every Worker implementation
now has a strict TypeScript source and reproducible generation/parity check.
The owner and customer modes use typed tool schemas/results, discriminated
approval-only proposal payloads, exact SKU/quantity draft items and typed
provider messages. Unknown provider outputs, history rows and tool arguments
are narrowed. Malformed catalog, order and coupon facts are rejected rather
than forwarded; duplicate tool IDs in one provider batch are refused. Valid
customer links, stock/price, existing-order priority, sample coupon and
fulfillment transitions, shared context and Bangla formatting are retained.

Tests use synthetic data and mock providers: the earlier suite plus typed
brain boundary cases, owner product/variant/order/coupon fixtures, net-order
totals and Chromium owner approval with disposable local SQL. No direct
database writer or external provider API was introduced by the brain.
Controller web UI and native app migration are still incomplete. This branch
is development only and has no production Wrangler configuration.

## Stage 10 — Controller Owner Agent screen and conversation state

The live-rendered owner Agent markup is replaced by a React component in
`src/ui/brain-agent.tsx`; the compatibility entry now exports the generated
TypeScript/React module. The existing dashboard mounts/unmounts it and its
delegated forms and buttons retain the same routes. One typed conversation
state owns the message history, a validated approval-only proposal, the
synthetic Gemini test, and connection transitions. Reset, shop changes and
Market disconnect invalidate pending results even if the next shop ID is
identical; approval also checks the original verified owner/store identity
and current proposal before the existing guarded RPC executes. Separate
project tokens and fixed adult-consented synthetic scenarios stay unchanged.
React renders model replies and proposal descriptions as text, never HTML.

The generated bundle is reproducible with `npm run build:typed` and is not
checked into Git. Use `npm run test:migration` and
`MARKET_SOURCE=/path/to/market-web COMMERCE_CHROMIUM=/path/to/chromium npm run test:migration:browser`
with the local fixtures. No provider request, real customer record, production
configuration, or APK was changed. Inbox and other browser views are still
legacy; this milestone is not a complete migration.

## Stage 12 — Website Inbox and channel navigation

The actual Controller Website Inbox and the standalone Market Control Inbox
now share the same React renderer in `src/ui/controller-inbox.tsx`. The
dashboard mounts and unmounts the Website root and separate channel slots.
React owns channel tabs, the Website connection prompt, other-channel
placeholders and channel setup. The Messenger receive-only pilot view remains
legacy and unchanged; neither its permissions nor the other channels are
activated. The existing delegated buttons, search and form handlers and the
guarded Market RPC routes remain in place.

`src/inbox/model.ts` narrows private thread and message data, validates
matching thread receipts, recognizes only trusted Market product anchors in
AI messages and sanitizes the call timeline and structured draft card. The
five search/unread filters retain normalization and counts. The read watermark
uses only inbound messages returned and painted in the selected thread,
and the receipt must match that lower bound. The order-history model retains
only the bounded totals, IDs, dates, status, quantities and sample amounts;
addresses, contacts and unrecognized fields are not copied. No additional
buyer checkout control is exposed in this owner-only pane. Caller-aligned
call summaries remain independent from text history.

The same React root is updated on polling, without replacing the focused
search or composer element. The selected conversation is keyed, with the
existing local per-thread draft and older-message scroll handling. Before
the dashboard replaces content the root is unmounted. An epoch includes the
explicit Market account generation, bound main owner and shop, and approved
store generation. The Inbox adapter rechecks that scope and mounted view
after credential acquisition and before a guarded RPC; these checks supplement
rather than replace the existing server authorization. No main/Market token
crossing or new write route is introduced.

The generated bundle is reproducible via `npm run build:typed`, not committed.
`npm run test:migration` and the local database/Chromium Inbox, owner, store
switch and sample-order browser checks cover isolated fixtures only. No
actual provider, hosted records, real payment, deployment or APK is changed.
Other Controller screens and orchestration are still legacy and require later
migration.

The older sample-order browser fixture predates the claimed-job catalog
route used by the current Worker. Its isolated database now applies the
existing voice/shared-context/catalog migrations and permits the two exact
secret-guarded anonymous RPCs, without weakening its per-project bearer
checks. The actual Worker and hosted schemas are unchanged by this fixture
maintenance.

### Stage 21 — Controller connected Market Home and analytics

The Controller Home management shortcuts, connected Market summary, and disconnected
owner/staff states now mount actual React components. Existing nested Home unit
chart is unmounted before its parent (also on logout), with the original
connected Market/owner guard and the all-recorded preview sales total unchanged.
The detailed Market Analytics uses React charts, daily table, refund/discount
and stock views in both Controller and standalone owner Market Control.

Controller has its own strict TypeScript analytics model. It retains the full
sorted `soldSkus` list and only slices the detailed seller top eight; the Home
chart still uses distinct highest/lowest sold units and counts unsold active SKUs.
The ten-paid-plus-one-unsold regression checks top 1–8, high 1–5, low 10–6, and
one no-record SKU. Valid data parity: 300 date-range comparisons and 100 Home
metric comparisons against previous JS. Recorded paid date remains Asia/Dhaka,
and invalid rows are not presented as known sales or low stock. No new monthly
definition, provider, schema, payment, hosted connection or production deployment.

The existing isolated store-switch fixture now compares the detailed chart to
the exact displayed synthetic snapshot (including its injected paid orders).
The older Market Control test reads its synthetic session from durable storage
when available, matching the existing auth implementation, and exercises the
standalone React analytics tab before returning to the Controller.
Its mock AI fixture also loads the already-existing shared-context and text
reply context schema and recognizes the exact two secret-guarded anonymous
Worker RPCs, just as the current chat-order integration fixture does. This is
test harness maintenance only, not a new permission or route.

### Stage 22 — Private Controller Finance

The owner-only purchase-cost, expense and preview profit/loss screen now mounts
actual React forms, cards, warnings, selects and expense rows. Strict TypeScript
projects only the documented private finance fields from the existing SQL report.
Monetary fields are not defaulted to zero; a known zero cost is distinct from
unknown null, and an incomplete report cannot display a complete net result.
The displayed net result remains the server's record, with a cents consistency
check; no new finance computation, ledger, tax invoice or real payment is created.

Cost forms validate exact selected SKU and revision, two decimal precision, and
the expected receipt including unchanged-value revisions. Clearing known cost
and voiding an expense retain the explicit confirmation. Expense dates remain
within the current Dhaka report interval; exact request fingerprints and receipt
IDs preserve the existing retry/idempotency behavior. Account/store/generation
guards apply before and after RPCs. Private state/root is cleared on reset,
logout or store changes, and no expense or cost fields are added to customer,
general catalog, or AI context. Existing SQL and production permissions remain unchanged.

### Stage 51 — standalone Market Control runtime
- Strict TypeScript now coordinates the separate Market Control product dialog/editor, order actions and invoice export, and website configuration form. Existing React views and selected-owner/store/account/revision checks remain in place. The standalone URL requires the verified selected main shop; it does not gain access by navigating to the route alone.
- Full strict migration suite, direct order/settings scope and delayed-action tests, and the actual standalone page inside the three isolated SQL store fixture pass. Product stock, website settings and an exact COD preview order transition affect only the selected store; no hosted account, customer data, real payment or production change.

### Stage 56 — standalone Quick Actions
- Strict TypeScript preserves the existing rules-only Quick Actions, with explicit proposal/approval/cancel and captured owner/account/store, exact product revision/stock, order state or settings revision before mutation. No AI provider or new permission.
- Full strict tests, direct stale-scope/revision/approval tests, and actual standalone isolated-store browser proposal/cancel/approved stock update pass. Production and hosted records remain unchanged.

### Stage 59 — standalone shell, coupon and password eye
- Strict TypeScript owns standalone state, UI and modal lifecycle, owner connection/entry handlers, admin navigation and analytics, sample coupon list and revision-guarded changes, and the classic password visibility observer. Existing React feature mounts, server authorization and independent-store scope remain.
- Full strict and focused state tests, actual local three-store and coupon create/edit flow, password masking at 320/390/1200px, and owner-tool browser/SQL regression pass. A first restock navigation timing failure was not reproduced on the unchanged retry; no live record/provider/signing or deployment occurred.

### Stage 62 — private Finance and local shop runtime
- Strict TypeScript implements the actual scoped financial report lifecycle and revision/receipt-guarded cost and expense actions, plus separate original-shop product and order action preparation. Account, store, owner/staff and exact captured revision boundaries remain.
- Full strict migration, focused stale identity and product revision tests, actual isolated finance, owner tools and store switch browser regression passed. No live changes or private hosted data.

### Stage 64 — business view and session cleanup runtime
- Strict TypeScript owns owner/store-aware navigation and view mounting decisions, cleanup of feature state and scoped storage, and logout/recovery coordination. Existing session and role boundaries remain unchanged.
- Strict migration and isolated browser regressions for store switching, finance, owner tools and Inbox/WebRTC passed. No hosted data, authentication or live deployment.

### Stage 89 — Meta receive-only TypeScript boundary

The signed webhook verifier and owned-page incoming text projection now have strict TypeScript sources under src/meta. The Edge Function retains its existing JS import paths as deterministic emitted modules. Strict migration suite, synthetic signed/invalid/oversize JSON tests, and isolated PostgreSQL + 390px Messenger inbox test passed. No Meta or Supabase deployment or live customer messages.

### Final web source and browser audit

The production Controller browser and Worker are implemented with strict TypeScript runtime modules, and React feature views. The receive-only webhook is also strict TypeScript. The source audit records 82 typed source files, 15 tracked emitted JS/MJS modules, 66 stable browser composition adapters/re-exports, and one intentional historical browser-local demo (web/app.js), which is not linked from the live entry pages. Compatibility adapters still contain browser wiring such as DOM mount, feature dependencies and scoped context construction; they are deliberately not represented as migrated handwritten TypeScript. Generated JS is the browser/runtime artifact, not an extra implementation. XML/HTML/CSS, SQL, build tools and tests retain their appropriate formats.

Run npm run audit:runtime (deterministic typed artifact check + explicit tracked-runtime manifest). The final strict migration suite and the entire five-suite browser command passed against local isolated SQL/mock provider fixtures: independent-store switching, Gemini tester consent, owner tools, bidirectional WebRTC/Inbox, and AI order draft to confirmed sample COD. The webhook signature/receive-only suite and separate Messenger inbox browser/SQL integration passed. No real messages, external provider calls, live writes, deployment or native install performed.
