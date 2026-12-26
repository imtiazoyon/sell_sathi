# Historical Main backend fixtures (Android branch)

This directory preserves the earlier Main Supabase schema, historical authenticated shop API, photo/Agent and Messenger receive-only pilot migrations. They support isolated native repository and legacy web regression tests; they are **not** the authoritative release directory of the current Controller or Market. Current deployment maintenance belongs in [the active Controller branch](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-web), and Market schema in [the independent Market repository](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/tree/main).

- [Migration sequence and responsibility](migrations/README.md)
- [Legacy authenticated Main pilot](ONLINE_PILOT.md)
- [Legacy Main product photo storage](PRODUCT_PHOTOS.md)
- [Legacy rule-based business Agent](BUSINESS_AGENT.md)

For isolated SQL regression, use a fresh disposable test database and the matching fixture instructions. Never rerun historical scripts on the hosted database merely to test. Main amounts use integer paisa and order lines snapshot unit price. Confirmation/cancellation adjust stock together; only confirmed paid orders count for the old Main sales total. Recording sample payment does not charge/refund anyone.

Only explicitly authorized authenticated shop operations should access Main data; shop membership is checked server-side and direct private-schema access is denied. Do not copy Market records/credentials here or expose either project's private schema from Android.
