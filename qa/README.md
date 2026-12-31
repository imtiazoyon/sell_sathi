# Private shared-data workspace
- Candidate only, distinct SalesSathi Controller and Market Workers; no deployment over production.
- Build: `node qa/build-qa.mjs controller`; do not modify production branch or original Worker.
- Static files and exact `POST /api/qa/gemini-chat` are protected by the existing Basic access secret `QA_ACCESS_PASSWORD`. No password changes.
- Optional new secret on this Worker: `GEMINI_API_KEY`; never commit or paste in chat. Missing key fails closed. No real provider calls during automated tests.
- The Gemini route requires matching same-origin, verified email and owner role, explicit adult non-sensitive prompt consent, bounded request/output/rate. Only prompt text plus a fictional product context goes to Gemini, no real inventory, owner or customer history, data mutations, credentials, tools, or actions. All other provider routes remain unavailable, including voice, native and Meta. No cron.
- Shared DB authenticated RPCs and business tools are unchanged. Shared writes can appear on the connected storefront, and existing live scheduler may respond to shared Inbox messages. Direct QA Gemini prompts and responses are not written to the database. No real customer data permitted in the free Gemini lane.
- Per-isolate attempt guard is best effort; Google project quota remains separate. Physical provider behavior requires the user's separate key plus consent.
