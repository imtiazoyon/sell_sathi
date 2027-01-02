# Launched Website Management (Controller candidate)

Inside existing Settings → Website Connections → Website Admin Connect:
connect the original verified source admin account, then use **Load launched
websites**, select the exact published site and manage that site directly.
No second password, guessed site URL, credential forwarding, new merchant
provider or common-tenant assumption. Target scope is verified by the
Market server on each request. The port calls only the fixed Market RPC URL.

The dynamic desk reuses Business Control tabs (Orders, Inbox, Finance,
Settings, Coupons). Both current sample COD and human-only Inbox status are
visible. Settings checkbox reflects current persisted COD setting but is
read-only for the dynamic store. Refresh launched sites after using separately
approved Setup Wizard activation; disabled Inbox is unavailable. No real
payments/refunds, courier, external channels, AI or voice are enabled.

The launched catalog starts empty: add/rename/remove only empty categories,
create draft product, review publish/hide, edit product details and
variant price/stock with revision/expected stock guard, and add variants.
All writes use explicit review+confirm. Full Admin panel remains available
from the wizard for uploaded product photos and template-specific tools
outside this desk. Finance remains a sample COD/expense ledger, not profit.

Source changes and target selection use unmount/identity guards; new target
panels are keyed by target ID+slug, stale responses discarded. Failed source
verification removes the dynamic panel. `LaunchedWebsiteControl` exports
`ManagedSelection` and optional `renderExtra(selection)` for root integration
of an additional verified developer panel. It does not implement developer
execution or give the model owner credentials.

Requires Market's additive dynamic owner operations migration and wizard
migration. Tests:
`npm run typecheck && npm run build:typed`
`node tests/launched-website-control-browser.mjs`
`node tests/template-owner-desk-browser.mjs`
`node tests/template-admin-connection.mjs`

The dynamic candidate extends the previous fixed-eight Business Control
candidate, not the live branch. Merge narrowly with the separate wizard
and Developer Mode candidates; regenerate typed modules from integrated
sources, not an earlier bundle. Production deployment remains unapproved.
