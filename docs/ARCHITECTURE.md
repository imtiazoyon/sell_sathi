# Controller architecture and file ownership

## Browser flow

`web/index.html` and `web/live.html` intentionally share the same markup.
`web/live.js` registers the dashboard renderer, binds UI listeners and router,
restores the session, then starts polling. These are the stable public entry
points. Keep each together when editing HTML.

| Directory / file | Responsibilities |
|---|---|
| `web/modules/controller/state.js` | One Controller UI state object, independent of Market state |
| `config.js`, `session.js` within controller | Public Controller endpoint and key; auth, refresh, RPC, reset and storage |
| `auth-ui.js` | Sign-in, signup, forgot/reset, verification callback and logout |
| `router.js`, `dashboard.js` | Safe fragment routes, history, polling, shop loading and serialized rendering |
| `ui.js`, `business-views.js`, `local-data-views.js` | Presentation helpers; connected Market and native legacy views |
| `actions.js` | Delegated forms/click/change handlers; dispatches commands to feature modules |
| `photos.js` | Main shop product picture conversion, private storage and object URL cleanup |
| `inbox-views.js` | Channel views and settings integration |
| `owner-agent.js` | Owner Agent conversation, draft and approval presentation |
| `web/modules/features/ai/` | Brain Agent, instructions, usage |
| `web/modules/features/business/` | Finance and restock |
| `web/modules/features/catalog/` | Market product management, bulk actions and spreadsheets |
| `web/modules/features/inbox/` | Notifications and Messenger pilot |
| `web/modules/features/security/` | Backup encryption/settings, staff management and staff portal |
| `web/styles/` | Extracted dashboard CSS in original cascade order |

Existing root feature JS names re-export the canonical modules for backward
compatibility. New implementations belong in the feature folder, not the
adapter. Feature modules keep the embedded Market adapter imports at their
original canonical URL (including version query where applicable) so account
state is not duplicated. Controller helpers share one `controllerState`;
no feature-local copy of the session/shop/snapshot must be added. View,
routing and action functions reference each other, but initialization happens
only in the entry point, after ES modules are evaluated; avoid adding startup
side effects to their imports.

## Market integration boundary

`web/market-control/modules/` is the embedded seller panel and bridge, not a
duplicate of the Market backend. `config.js` selects active store, `main-owner.js`
validates Controller owner plus shop and Market owner binding, `account-session.js`
keeps Market authentication separate, `api.js` calls the Market API, and
`state.js` owns its UI state. The store registry/onboarding/connection modules
coordinate selector and readiness, not provider approval.

Both projects are independent: Controller Supabase owns merchant/shop access,
Market Supabase owns its own products, customers, orders and messages. Market
API access never uses Controller tokens; Controller API access never uses
Market credentials. Authorization is also enforced by RPC and server checks.
Keep server-side permissions, identity checks, database/RLS policies and AI
approval gates intact. Do not infer owner rights from the displayed page.

## Server and migrations

`worker/index.mjs` handles `/api/agent/*`, static assets and scheduled work.
`worker/brain.mjs` owns authenticated model/tool actions and customer reply
orchestration; `worker/ai-instructions.mjs` and `worker/ai-usage.mjs` own their
respective routes/data. `wrangler.jsonc` is the deployment contract; retain
existing route, asset and binding names. Supabase Edge Functions live under
`supabase/functions/`. Migration ordering and test instructions are in
[DEVELOPMENT.md](DEVELOPMENT.md).

Additional feature docs: [AI brain](AI_BRAIN.md), [multi-store](controller-multi-store.md),
[restock](controller-restock.md), [staff](controller-staff.md),
[backup](controller-backup-security.md), [bulk catalog](controller-bulk-catalog.md),
[AI usage](controller-ai-usage.md), [phase 1](controller-phase1.md).
