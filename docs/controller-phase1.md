# Controller phase 1: AI, Inbox and notifications

This is the existing free-tier, sample-only SalesSathi pilot, not a production
payment/courier launch. The independently authenticated Market database remains
the source of truth; the native SalesSathi database and Android app are unchanged.

## Owner workflows

- **Agent:** ask about products and orders, or request one exact product edit
  (price, stock, title, category, description, visibility, variant), sample
  COD coupon change, or sample fulfillment transition. Review the proposed
  values and approve or discard. The model performs no write. Existing Market
  RPCs remain authoritative; revision and order-state guards reject stale
  proposals. Returns require an explicit restock choice. All shipping, payment
  and refund statuses are sample records only.
- **Settings → AI Instructions:** choose language, tone, reply detail, layout,
  and next-step preference separately for Owner AI and Website Customer AI.
  Profiles are private, validated enumerations in Market, not unrestricted
  prompt text. The defaults preserve the previous spacious reply formatting.
  Hardcoded order, checkout and safety messages and permissions do not change.
- **Notification bell:** authoritatively reads current Market notices (recent
  orders and buyer messages, older pending orders, active products with stock
  at most five). In-browser read/dismiss/restore state is scoped to the verified
  owner, shop and Market account; manual notification acknowledgements do not
  sync to other devices. Actual Inbox read watermarks also mark the matching
  message notices read on the next refresh; an AI reply alone never does so.
  Opening a notice navigates to the relevant page. No push service,
  e-mail, background notification or paid subscription.
- **Website Inbox:** filter all/unread/needs reply/AI replied/Human replied,
  search buyer display name, latest preview or chat reference, and expand a
  selected buyer's bounded sample-order history. Verified Market admins get
  individual server-side read watermarks; buyer/anon cannot use these APIs.
  Customer addresses or contact info are not included in the history summary.
  Human priority, single Send and the attribution labels remain unchanged.
- **Customer AI order:** a model-suggested quantity is not authority. A missing
  or ambiguous quantity triggers clarification rather than assuming a number.
  Exact SKU and quantity are checked; a review card never reserves stock or
  creates an order. The verified customer reviews and explicitly confirms.

## Schema order

On the **Market project only**, after existing Phase 2, customer AI timer and
chat_order_drafts migrations, apply these tested SQL files from the Market repo:

1. backend/controller_agent_order_guard.sql
2. backend/controller_ai_instructions.sql
3. backend/controller_inbox.sql
4. backend/controller_notifications.sql

The first adds a guarded admin RPC for AI order approvals without replacing
existing checkout. The second adds private profile storage and extends existing
authorized snapshot/claim functions. The third adds private per-admin read
watermarks, buyer-safe list extension and admin-only scoped history. The fourth
adds a read-only event/stock feed with the existing Inbox seen cursor. No existing sample product/order/message rows
are deleted or seeded. Publish Controller assets/Worker only after all SQL
migrations verify; Market storefront code is unchanged.

## Test locally

Use existing pinned local Market/PGlite dependencies; never run test fixtures on
the hosted database. Set MARKET_SOURCE to the checked-out Market repo.

- Worker: tests/controller-owner-tools.mjs, tests/controller-ai-instructions-worker.mjs,
  tests/chat-order-draft-worker.mjs, brain-pilot, product-links, reply-format,
  customer-ai-timer and phase2-owner-totals.
- Browser with isolated synthetic auth + SQL + mock model:
  tests/controller-owner-tools-browser.mjs, tests/controller-ai-instructions-browser.mjs,
  tests/controller-inbox-browser.mjs, tests/controller-notifications-browser.mjs,
  tests/chat-order-browser.mjs and tests/market-control-local.mjs.
- Market npm test includes controller-inbox.mjs and all earlier regressions.
  Actual hosted Gemma responses require an authenticated owner/customer smoke test.
