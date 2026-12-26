# SalesSathi authenticated online pilot

> Historical Main API pilot reference. This is not the current hosted Controller or independent Market. See [Android architecture](../docs/android/architecture.md) before following any older integration instructions.

Open /live.html on your deployed web demo. /index.html remains the independent
offline demo. Use synthetic product and order data only for pilot testing.

For a new Supabase project apply migrations 001_initial.sql, then
001b_private_schema.sql, then 002_authenticated_pilot_api.sql in that order.
Enable the Data API, keep auto-grants off, and keep private schema salessathi
out of the exposed schemas. Only the explicit public ss_* functions have
authenticated execution grants. Authentication is checked server-side;
all shop-scoped operations verify membership. Direct table access is denied.

Set Authentication > URL Configuration: Site URL to the deployed
/live.html URL and add that exact URL as an allowed redirect. Keep email
confirmation enabled. The built-in email sender is limited to organization
members and 2 emails per hour; test with the owner's project email. For wider
use configure a custom SMTP provider or Google OAuth. Do not disable email
verification or paste secrets into the repo. Only a public publishable key is
present in the frontend. Google/SMS buttons are intentionally disabled until
their providers are configured. Staff membership schema exists; invitation
and management UI are not implemented yet.

The synthetic SQL tests run inside transactions and roll back records.
On a real device: register and verify your own email, log in, create a sample
shop and product at BDT 500 / stock 3, create and confirm order quantity 2,
record received payment, confirm sales BDT 1,000. Log in in a second browser,
refresh, and verify stock 1. Cancel and verify stock 3 and zero sales.
Actual payment, refunds, live inbox, AI and Android cloud sync are not enabled.

