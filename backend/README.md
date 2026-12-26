# SalesSathi Controller backend

The Controller uses authenticated Supabase RPCs, PostgreSQL and private
storage for native shops, products, orders and its Messenger pilot. Business
Agent and customer AI orchestration also use the Cloudflare Worker; the
independent Market project retains its own data and migrations. See
[architecture](../docs/ARCHITECTURE.md) and [developer guide](../docs/DEVELOPMENT.md).

## Migration ordering

For a fresh isolated test environment, the Controller files in `migrations/`
are ordered:

1. `001_initial.sql` — baseline relational schema
2. `001b_private_schema.sql` — private schema access
3. `002_authenticated_pilot_api.sql` — authenticated API functions and role checks
4. `003_product_photos.sql` — private product images
5. `004_business_agent.sql` — Agent data and guarded functions
6. `005_business_agent_cron.sql` — scheduled work, with provider prerequisites
7. `006_messenger_inbox_pilot.sql` — Messenger pilot

For provider-specific auth/storage/extension requirements, see
[Online Pilot](ONLINE_PILOT.md), [Product Photos](PRODUCT_PHOTOS.md) and
[Business Agent](BUSINESS_AGENT.md). Tests in the repository's `tests/`
directory create local synthetic SQL environments; prefer those to a
production database connection. Never rerun baseline files or apply Market
migrations against the existing Controller production project; inspect actual
migration history and review any requested change before applying it.

## Invariants

Amounts use integer paisa and order items snapshot the unit price.
Confirmation and cancellation adjust stock atomically. Only confirmed paid
orders count in the baseline sales totals; recording payment never charges or
refunds a customer. Derive rights from authenticated user/shop membership and
restricted RPCs. Do not expose private schemas or direct database credentials
to the browser/Android client.

## Historical baseline-only smoke test

The initial schema milestone originally used the following on a new
disposable PostgreSQL database. This is not the full current backend setup:
```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/001_initial.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/orders.sql
```
