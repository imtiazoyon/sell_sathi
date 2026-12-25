# SalesSathi web demo

This is a static browser-local demo. Serve this folder over HTTP (for instance, from the repository root run `python -m http.server 8000 --directory web` and open `http://localhost:8000`). No dependencies or build command are required. For static hosting, publish the `web` directory.

Use Demo mode to add sample products, confirm or cancel orders, record payment,
and try the simulated inbox. State is saved to localStorage in the current browser.
No real credentials, customer data, payments, chat, Android sync, or Supabase
connection are included. Do not enter real customer information in the demo.

For the next milestone, use an authenticated shared API and the PostgreSQL
schema in `backend/`. Do not include database credentials in this frontend.

## E-commerce Market Control

Home, Settings, and Agent expose an owner-only Market Control link. It opens the control panel under the SalesSathi origin while keeping the original Market backend (project frbikbjrecggtztnohrg) as the single source of truth. The main project (gkugkjjgjamxqbfmbfzn) is only used to validate the signed-in verified owner and selected shop membership; no product, order, or message copying, shared service credentials, or database migration. The verified Market administrator with the same email signs in separately. Market auth and main auth tokens are isolated per origin session and are never sent to the other project's API. The panel supports Market product add/edit/photo/hide/delete, stock, order confirm/cancel/mock-paid, rule-based Agent with human approval, storefront settings and buyer Inbox. Existing separate E-commerce Seller Center reads and writes the same data. A main logout clears the Market-control session storage on that tab. No production payment, Meta messages or paid AI is activated.

The pinned client modules and original chat assets in `web/market-control/` derive from Market commit `c9ca7a8a2edc0f7c23a3ffa78b76174860917352`; `main-owner.js`, `main.js`, `api.js`, the separate session-storage namespace, and administrative header are integration-specific. On future Market client changes, update the corresponding pinned modules and run cross-control tests before release. Market public API contracts are shared; data never duplicated.

Local integration verification: with the exact Market checkout available, run `MARKET_SOURCE=/path/to/Sell_sathi_E-commerce- node tests/market-control-local.mjs` using the existing PGlite + Playwright + headless Chromium test dependencies. Uses two synthetic Auth issuers and two isolated real SQL databases. No real orders, messages, email or external SaaS data touched.

### Main Products controller
After Market Connect, the main SalesSathi Products section automatically selects the connected E-commerce source, showing all non-deleted products (including hidden), search/pagination, stock/price/edit/photos/add/hide/delete. Home reports Market counts separately from native shop counts. Foreground Products and Home poll on an idle 20-second interval; edits and focused inputs are preserved. Refresh and return to Products re-read the Market server, never write Market products into main SalesSathi. Existing native inventory remains a separate explicit source and staff cannot see Market controls. The same verified owner and Market admin session gate applies to both control views; Market data and action tokens are used only against the Market project. Native Android remains unchanged in this web release.
