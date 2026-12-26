# Archived Main browser pilot (Android branch)

These files are retained as historical source/test context for the earlier browser-local demo and authenticated Main API pilot. They are not the production Controller or E-commerce frontend. The Android Live Controller opens the current deployed website from [the active Controller branch](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-web); current Market storefront/source is [separate](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/tree/main).

For a local-only look at the historical offline demo, serve `web/` over HTTP from this checkout (e.g. `python -m http.server 8000 --directory web` and open `http://localhost:8000/`). Demo mode uses localStorage with sample products/messages/orders. Avoid `live.html` in unsandboxed inspection because its legacy authenticated Main UI may refer to hosted service configuration. Use isolated mocked API fixtures for legacy online tests.

Do not deploy the Android branch's `wrangler.jsonc` or these archived assets to the active Controller Worker. Do not use real credentials, customers or payments in the demo. See [Android architecture](../docs/android/architecture.md) for current mode boundaries.
