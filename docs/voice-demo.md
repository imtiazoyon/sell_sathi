# SalesSathi verified-account Gemini Live pilot

This is a five-minute, audio-only test of Gemini Live 1 (`gemini-live-1`).
It is **disabled by default**. It is not a public customer call, telephone
service, real order, or payment integration. Do not enable billing for the
demo. Keep actual customers, their personal information, chat history and
orders out of the pilot. There are two fictional catalog facts in the locked
system instruction. No customer or product database snapshot is forwarded to
Google, and only the local end_demo_call tool is supplied, with no business or database tools.

## Setup (owner action, after both candidate versions are published)

1. Open Google AI Studio API Keys at <https://aistudio.google.com/api-keys>.
   Create a restricted Gemini API key in a project that is on the **Free** tier.
   Confirm the active project quota; do not upgrade or attach billing. The
   published Free Tier allowance may differ from the project's actual limits.
2. In the Cloudflare **sell-sathi** Worker, Settings → Variables and Secrets,
   configure these two **Secret** values, not preview bindings:
   - `GEMINI_API_KEY` — the new restricted Gemini key.
   - `VOICE_DEMO_ENABLED` — `verified` to permit verified buyer and administrator accounts. The older private mode uses `true` plus `VOICE_DEMO_TEST_EMAIL`.
   Save/deploy. Never enter a long-lived Google API key in chat, repository,
   browser storage or a screenshot. Do not remove other existing secrets.
3. Sign in to E-commerce with a verified buyer or administrator account. Go to
   Inbox → AI Call Demo. Read the consent notice; only start with fictional test
   speech. Ask for the notebook price or pen stock in Bangla. Try mute/unmute and
   End call. Re-test on the actual Android phone and desktop.
4. To disable: set `VOICE_DEMO_ENABLED` to `false` (existing tokens expire in
   at most five minutes); revoke the dedicated key when removing the pilot.

## Backend boundary

`POST /api/agent/voice-demo` only accepts the exact Market origin and an
authenticated Market bearer from a verified email account in verified mode; private mode still requires the email allowlist. The Worker
checks identity via the existing Supabase Auth user endpoint, not a shop or
order snapshot. The consent version is the only accepted JSON field.
The existing Worker limiter uses linked per-account weighted admissions (one nominal admission per minute in verified mode), and Gemini Free-project quota bounds request
admission; the Worker limiter is best effort, not a global daily counter.

The Worker requests one scoped ephemeral token from Google's
`v1beta/auth_tokens` endpoint using a server-side secret, locking an
audio-only model setup with only the bounded end_demo_call tool. New sessions must start within 30 seconds;
messages expire five minutes after issuance. Tokens are single-use, not logged,
not stored in browser storage, and responses are no-store. The browser uses
the constrained WebSocket endpoint. The server never relays/records speech.
Google's Free Tier may use submitted audio/data to improve its services; the
user must explicitly consent. Do not use real customer data in this demo.
There are no schema changes, new Google payments or automatic delivery.

Local verification: `node tests/voice-demo-worker.mjs`. Simulated provider;
must still verify real Google key/session, actual Bengali audio quality,
and a real Android phone before any customer rollout.

Official docs:
- <https://aistudio.google.com/docs/live-api/ephemeral-tokens>
- <https://aistudio.google.com/docs/live-api/capabilities>
- <https://aistudio.google.com/docs/rate-limits#gemini-live-1>
- <https://aistudio.google.com/docs/pricing#gemini-live-1>

Call metadata requires the additive E-commerce `backend/voice_call_records.sql`
migration. After successful Gemini token minting, the Worker requests an
authenticated server-issued call record (using the existing server writer
secret, never the Gemini API key as the database credential). Only its UUID
returns to the browser; no customer snapshot is loaded. If call metadata
issuance temporarily fails, the voice call remains usable and the client
states that its call record is unavailable. Start/end reports are bounded
and idempotent, and no text messages, transcripts or recordings are created.
