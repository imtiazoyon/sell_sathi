# Gemini-only migrated Controller candidate

This branch starts from the separate, password-protected shared-Supabase QA branch, **not** the live production ref. Cloudflare still hosts the Worker/web assets; Cloudflare Workers AI is not an inference provider in the new runtime.

## Normal routes, not a replacement test screen

- Ordinary owner `POST /api/agent/chat`: Gemini **gemini-3.5-flash-lite** via Google GenerateContent.
- Website Inbox immediate `/api/agent/customer`, guarded native immediate `/api/agent/customer-native`, and scheduled matured Inbox queue use the same Gemini-only text factory, one conversation at a time. Existing role, shop, independent Market credential, exact thread claim, human-priority, read-only customer tools, and explicit owner proposal/order draft rules are unchanged.
- Browser/native voice token and public catalog tools retain Gemini Live **gemini-live-1** and their independent verified-account/explicit microphone-consent/request/route restrictions. Native voice and text default-off gates remain intact.
- Existing synthetic-only diagnostic routes stay separate from normal chat and cannot forward arbitrary inputs.
- Local deterministic exact SKU/price/stock lookups, review nudges, manual tools and other non-model business logic remain local. Meta remains receive-only; no provider message sending was added.

The fixed Google HTTPS endpoint accepts only reviewed route input. The API key stays in the Worker header, never in a browser or APK. The shared adapter retains provider-native function call parts and thought signatures, validates allowed tools/results, and caps the existing tool loop at three calls. It refuses redirects, disallowed tools and malformed provider responses, and fails closed on quota or provider failure; **no Workers AI or other model fallback**. Owner proposals do not execute until separate approval; customer order drafts do not create orders. The historical AI usage database is not a provider quota or billing ledger and may include old records.

## Deployment settings and safety

Existing `AI_DEMO_ENABLED` and `CUSTOMER_AI_ENABLED` flags alone are insufficient. To enable normal real Gemini text a deployment must separately set `GEMINI_TEXT_ENABLED=true`, `GEMINI_TEXT_PROCESSING_APPROVED=true` **after reviewing the processing and consent policy**, configure the server-held `GEMINI_API_KEY`, and retain existing validated secret and rate-limit bindings. Native capability flags remain separate. Do not copy or expose any live production key. Google free-tier content processing terms and project eligibility must be reviewed before sending actual user text. Redaction and bounded tool results are not a guarantee that arbitrary free-form text contains no sensitive data.

**This private shared-database QA deployment keeps all `/api/` routes 503 and has no cron or provider credentials.** It is not a live end-to-end Gemini test. Shared database manual writes may appear on the old live site and can trigger the old site's AI scheduler, so do not send real/private test messages or assume the shared database isolates them. Use synthetic fixture suites to test automated reply paths before separately approving actual provider activation. Preserve production Cloudflare and Supabase unchanged.

Official docs: https://ai.google.dev/gemini-api/docs/models , https://ai.google.dev/gemini-api/docs/function-calling , https://ai.google.dev/gemini-api/docs/thought-signatures , https://ai.google.dev/gemini-api/docs/pricing .

## Tests

`npm ci`, `npm run typecheck`, `npm run build:typed`, `npm run test:migration`, `npm run test:migration:browser`, `node qa/build-qa.mjs controller`. Test-only fixture transport injection in existing regression suites exercises business/SQL contract; `tests/gemini-normal-routes.mjs` additionally exercises **the default Gemini transport** against a simulated Google API and synthetic DB: no real service call, key, customer data or hosted write. Real provider/network/device responses remain unverified.
