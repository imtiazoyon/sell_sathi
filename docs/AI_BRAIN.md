# SalesSathi central AI pilot

## What's implemented
- Same-origin Worker API `POST /api/agent/chat` on the main website and a replaceable provider function using Cloudflare Workers AI **Gemma 4 26B A4B**.
- Owner must have independently verified SalesSathi owner and matching verified Market administrator accounts. Each token goes only to its own Supabase project. Neither token nor service credentials are sent to the model. Server tools return bounded product facts and order summaries (no customer names, email, phone, or checkout delivery address).
- Read-only Main inventory; Market product search, totals and orders, plus single proposed product create/price/stock/hide/show/delete or preview order confirm/cancel/pay. Model cannot execute. Explicit user approval uses existing Market account RPC and product revisions. Site settings mutations are not exposed pending coordinated settings revision protection.
- Owner UI and simulated customer reply preview on the Agent screen. Customer preview has only active public Market product search, no write or private order tools, and cannot actually send a message. Current chat is held in browser memory and cleared on logout/shop change. Existing Market mutation receipts/audit remain authoritative. Durable conversation storage/agent action audit is a separate production feature.

## Free limit and deployment
The owner provided the Workers & Pages dashboard showing the Workers **Free** plan request cap of 100,000/day and Upgrade option. This release candidate sets `AI_DEMO_ENABLED=true` for the owner-only pilot, subject to explicit live approval. Do not enable on a Workers Paid plan: the free allocation is 10,000 neurons per day, and the Free account stops at quota. No paid plan, prepaid credits or alternate provider fallback. Limit requests per owner, at most three inference iterations per message, fixed output cap. Cloudflare rate-limit binding is approximate; free provider hard cap is the safety boundary. Restrict initial endpoint to the dual-auth Market owner, not public customer traffic.

Official docs:
- https://developers.cloudflare.com/workers-ai/platform/pricing/
- https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/
- https://developers.cloudflare.com/workers-ai/features/function-calling/traditional/
- https://developers.cloudflare.com/workers/static-assets/binding/
- https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/

Candidate build: `npx wrangler deploy --assets ./web --dry-run` (no deployment), `node tests/brain-pilot.mjs`, and `MARKET_SOURCE=<current-market-checkout> node tests/market-control-local.mjs`. Test fixtures use simulated inference with real isolated SQL. Actual Gemini-family Gemma 4 response in public Playground passed one synthetic Bengali test about 3 stock and no delivery; actual API tool-call round trip still needs verification after owner authorizes the free binding. First connected test uses a harmless read and one proposed action which is discarded. Do not use real customer messages or real actions until that passes.

## Next steps: same brain, multiple channels
1. Add durable, tenant-scoped conversation/audit and exact per-shop quota; keep tokens and customer identity out of inference, explicitly define retention/deletion. Queue reply drafts with idempotency, provenance and human approval. Add human takeover, kill switch, and policy/availability checks before sending any actual message.
2. Add the Market website Inbox channel adapter (verified buyer session and private per-buyer conversation). Use customer-only tools including public inventory; own order status only after verifying buyer identity/ownership. Start with drafts or internal preview; do not silently enable autoreply on existing threads, and ensure customer knows AI is responding.
3. Meta Messenger and Instagram adapters use signed webhooks and approved permissions. Messenger test webhook accepted but actual Page messages still pending Meta app publishing. Instagram not connected. No automatic sending until per-channel permissions and recipient eligibility verified.
4. Inbox **voice call** button is browser microphone and internet, not a PSTN telephone number. Start with explicitly consented synthetic voice testing. For native realtime speech, Gemini Live 1 offers free-tier test eligibility but free input/output can be used for product improvement; never send real customer audio without verified privacy terms/permission. Alternate speech-to-text (Whisper) → same Gemma brain → supported Bengali device TTS. Voice should use the exact same customer permission boundary and no admin changes. Stop/disconnect button and microphone indicator, no recording before consent, avoid auto-approval via voice. Provider setup and actual audio/latency/Bengali tests pending.
