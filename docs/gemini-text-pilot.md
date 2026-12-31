# SalesSathi Gemini text test (disabled by default)

> Historical pre-migration notes. The current Gemini-only QA candidate is documented in [GEMINI-ONLY-QA.md](GEMINI-ONLY-QA.md); the old live rollout remains unchanged.

Chosen direction: same Gemini provider, Gemini 3.5 Flash-Lite for typed messages and Gemini Live 1 for call audio. The live catalog/AI instructions and customer context model stay independent of the provider. The existing production Gemma route, scheduled jobs, voice, and Meta flow are untouched in this candidate.

Google's free tier may use submitted material for improvement; use only synthetic adult-consented material here, never private customer or Meta messages. No paid billing is authorized. Check the account's free-tier eligibility, quota, region and current terms before enabling or making the first actual provider request. Do not activate this endpoint for the public. A live migration of actual customer and owner conversation data requires a separate review of data handling, consent and channel terms, then specific approval.

Test via Controller Agent > Gemini Text · নমুনা পরীক্ষা. Choose one of the three fixed scenarios and consent. The candidate endpoint requires:
- Existing verified, allowlisted Controller owner and an owned business profile.
- Same-origin request and exact fixed scenario enum; no arbitrary message payload.
- Existing server-side Gemini key, `GEMINI_TEXT_PILOT_ENABLED=true` and `GEMINI_TEXT_PILOT_OWNER` set to the actual verified owner account on the Worker. Missing either disables the endpoint. Do not set these until authorized; no private key in client or GitHub.
- Existing limiter; three model rounds maximum. Rate/quota/provider errors fail closed, no fallback or automatic retries. No business writes or conversation history storage. Synthetic product IDs never link to real items.
- Model ID and elapsed time shown separately; model reply comes from the same central customer brain and read-only catalog tool with fixed sample data, not an actual order.
- Remove/disable the pilot flag to stop testing.

## Verification
Run `node tests/gemini-text-route.mjs` and `COMMERCE_CHROMIUM=/path/to/chromium node tests/gemini-text-browser.mjs`: direct and mock Worker UI tests pass (390 and 1280px). Twelve existing targeted brain, call, context, product-link, draft, instruction, usage and speed tests pass. Existing unrelated controller-module-graph test already fails on the unmodified baseline because index.html and live.html differ; this candidate does not alter them. These tests use no real API key or provider/account/customer data. Provider availability, Bengali response quality, actual latency and free quotas remain to be verified with the gated synthetic pilot. No migration or actual deployment performed.

References:
- https://aistudio.google.com/docs/models/gemini-3.5-flash-lite
- https://aistudio.google.com/docs/models/gemini-live-1
- https://aistudio.google.com/docs/terms

## Expanded verified tester pilot
With explicit owner approval, set `GEMINI_TEXT_PILOT_ENABLED=verified` (secret). Main Controller still requires a verified shop owner, and the new exact Market-origin route accepts only an independently verified Market account with explicit adult/synthetic consent. This mode is not an automatic AI reply and cannot accept custom text. The same shared approximate Worker rate-limit key is charged for each test submission in addition to a project-scoped account key; the Gemini free-tier project caps remain authoritative across locations. Set the existing secret back to `true` to restore original single-owner access, or remove/disable to stop all tests. Current real website and Meta message flows stay on their existing models. No database migration, no private customer data or Meta messages sent. The Market Inbox test is a separate modal, not a conversation entry.
