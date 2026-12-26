# Market staff permissions (Controller Phase 2)

Primary SalesSathi Market only. No customer storefront changes. An existing
verified Market buyer account can be granted one or both read-only permissions:

- Inventory: product ID/title/category/current stock/visibility (including hidden
  products but never deleted records, cost, price, or other sensitive fields).
- Order status: most recent 100 order IDs, timestamps, status, fulfillment state,
  and item quantities. No buyer name, address, phone, email, payment, or totals.

From Controller Settings → কর্মী ও Activity Log, a matched, verified main owner
and Market administrator can grant, update, revoke, or reactivate permissions.
The existing Market administrator is authoritative server-side. Staff never
receive the administrator role; their ordinary buyer rights are unchanged.
No invitations are sent. Staff must create and verify their existing Market
login separately, then use `/staff-portal.html` (linked in Settings) with that
login. The portal uses its own in-memory access token; never copies the main or
Market administrator session. Reload/sign-in is required when the session expires.

Every portal data request rechecks current verified email, staff permissions,
and linked Market workspace. If the grant is revoked, a new request is denied
immediately; the page clears data before refreshing on demand, when returning
to the tab, or once per minute while foregrounded. Already viewed/copied data
cannot be retroactively revoked. A changed email invalidates the old grant;
owner may explicitly reauthorize that same account with the new verified email.

The owner sees recent 100 permission/access events and recent 100 existing
Market action records. Actual grant/update/revoke events are recorded; successful
portal reads are coalesced at most once per hour for a given permission set.
Legacy actions may not identify an actor; customer/system actions display a
generic actor label. This is not an exhaustive sign-in, read, or platform audit.
No new staff write tools or Inbox access are enabled. Demo cap: 20 active staff,
100 membership records (including revoked), no paid services.

Migration: Market `backend/controller_staff.sql` after Controller phase 1.
Local sample-only verification:
- Market: `node tests/controller-staff.mjs`
- Controller: `MARKET_SOURCE=/path/to/Market node tests/controller-staff-browser.mjs`

Production account testing and release require explicit approval. No external
account creation or live data mutation was performed for this implementation.
