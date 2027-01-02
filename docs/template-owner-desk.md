# Website Business Control

Candidate extension of the old Controller only. Preserves existing
Website Admin Connect and product/stock panel. After verified per-store login,
the desk exposes Orders, Inbox, Finance, Settings and Coupons. The selected
store is fixed in the port and each operation rechecks exact owner access;
switching/unmounting a store discards stale responses. Server writes require
explicit review/confirm (except an intentionally typed human reply, and
automatic per-owner read position when opening an inbox message).

Requires the Market repository's additive
`db/hosted/market-controller-owner-ops-proposal.sql` (not deployed).
The canonical account RPCs remain the only order status, human send and
settings/coupon write paths. No new payment/AI provider actions.

Build: `npm run typecheck && npm run build:typed`. Test:
`node tests/template-admin-connection.mjs` and
`node tests/template-owner-desk-browser.mjs`.
Merge by preserving any newer Owner Developer Mode changes in the two narrowly
modified source files (template-admin-connection.ts and
template-admin-connections.tsx); include the new component, billing helper,
scoped style additions and test. Regenerate the typed runtime and React bundle
after integrating other candidates. No production release performed.
