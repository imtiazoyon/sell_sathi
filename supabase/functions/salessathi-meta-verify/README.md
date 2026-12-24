# Meta callback verification pilot
This is an isolated verification-only endpoint, not a live inbox. It accepts Meta's challenge and validates signed Facebook Page and Instagram event payloads. No messages, identifiers, tokens or payloads are stored; no replies or Graph API calls are made. Do not send real customer traffic to it until the scoped inbox is implemented.
- Set META_VERIFY_TOKEN (random >=24 characters) and META_APP_SECRET in Supabase Edge Function secrets directly; never commit or send them in chat.
- Use this endpoint's HTTPS URL and the same verify token in the Meta Developer App dashboard.
- For external webhook callbacks, deploy with verify_jwt=false; code verifies the challenge and HMAC-SHA256 authentication itself. With either secret missing it responds 503.
- Use Meta's own synthetic test event after setup. Verify only with a designated test app. Production inbox, customer messages, permissions, token storage, tenant routing, deduplication and human approval are a separate step.
- Test: node tests/meta-webhook-verification.mjs (Node 24). 
