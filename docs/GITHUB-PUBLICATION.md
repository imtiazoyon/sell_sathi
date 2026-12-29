# GitHub source publication

This branch contains the complete Android Controller Native QA 1.0.0 shipped source, imported from the verified source archive.

- Archive SHA-256: `d2e62c7be86db98afb83a045913892aa08bcc35e50ed0c1f2dc86fdb5f8c4f49`
- Archive: 180 files, including the standard Gradle wrapper JAR.
- All 179 entries in `SOURCE_CURRENT_SHA256SUMS.txt` verified against the archive; the manifest itself is the 180th original file.
- Every original file's content is retained. The publication adds this note, a changelog and a local QA output ignore file, and sets executable mode for the shell wrappers. The original manifest continues to verify the original shipped files.
- Publication reran the XML/contrast and exact HTTPS RPC allowlist source tests; both passed. The full JVM/SQL/compiled APK evidence is the original release evidence, not a rebuilt device test.

This Android-only branch has no Cloudflare Worker code or deploy configuration, and no automatic deployment workflow. It must not be merged into the live website branch without a separate integration review. Historical SQL in `backend/reference-*` is reference/test-only; `backend/candidate-market` contains isolated candidates, **not** deployed migrations. No signing keys, API secrets, accounts, real customer records, generated APKs, SDK caches, or local credentials are included. Public client publishable keys are required by the native client and are not private service-role keys.

Start with the root [README](../README.md), review [final QA](PHASE12-FINAL-QA.md), and use the [device test checklist](SalesSathi-Controller-One-Test-Checklist-BN.txt).
