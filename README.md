# SalesSathi Controller

SalesSathi is a merchant's business-control dashboard. It manages its own shop
and connects independently authenticated SalesSathi Market stores. It is
**not** the customer storefront.

## Where to work

| Project | Repository / branch | Role |
|---|---|---|
| Controller web (this branch) | [imtiazoyon/sell_sathi · salessathi-web](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-web) | Merchant dashboard, inbox, Agent, settings, Cloudflare Worker |
| Native Android | [imtiazoyon/sell_sathi · salessathi-android-online](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-android-online) | Android app and its Java/XML sources |
| E-commerce | [imtiazoyon/Sell_sathi_E-commerce- · main](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/tree/main) | Independent customer storefront and Seller Center |

Start with [Architecture](docs/ARCHITECTURE.md) for file ownership and
[Development & maintenance](docs/DEVELOPMENT.md) for local tests and debugging.
The older Android source carried on this branch is historical; maintain the
online Android app on its own branch.

## Source map

```text
web/
  index.html, live.html       Stable dashboard entry pages
  live.js                    Controller entry/bootstrap
  styles/                    Page and connection styles
  modules/
    controller/              Session, state, views, actions, routing and photos
    features/                AI, business, catalog, inbox and security
  market-control/            Embedded Market panel and integration adapter
  staff-portal.html          Separate staff portal
worker/                     Server-side Agent, AI usage and permissions
backend/migrations/         Controller schema SQL; ordered, do not re-run live
supabase/functions/         Controller project Edge Functions
tests/                      Synthetic browser, SQL and Worker regressions
scripts/                    Validation and developer tooling
docs/                       Architecture, features and development guidance
wrangler.jsonc              Worker routes, assets, bindings and scheduler
app/, gradle*               Historical Android code; not the web deploy target
```

The Controller web runs as browser ES modules (no frontend compilation);
Cloudflare serves `web/` and runs `worker/index.mjs`. The existing production
Worker is `sell-sathi`. The Market project owns its catalog, orders and inbox;
the Controller requests authorized actions and never copies those records into
its own database.

## Quick start

Install the development tools listed in [Development](docs/DEVELOPMENT.md),
then run tests with synthetic data. Do not point development fixtures at
production. Runtime hosting does not require Node dependencies; Node is used
for local tests and Wrangler validation only.

```sh
node scripts/validate-store-connectors.mjs
node tests/product-photos-unit.cjs
MARKET_SOURCE=/path/to/Sell_sathi_E-commerce- \
  node tests/market-control-local.mjs
```

Cloudflare, Meta and Supabase privileged credentials belong in their secret
managers, not Git or frontend code. Business/payment/channel features can have
different readiness states; local fixture success does not imply production
provider approval.
