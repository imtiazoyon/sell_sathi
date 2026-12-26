> Historical pilot documentation. For the active Native v1 application, see docs/android/native-v1.md.

# Find and fix issues quickly

| Symptom | Start in | Reproduce safely |
| --- | --- | --- |
| Wrong startup screen / offline navigation / channel Back | `MainActivity.java`, `controller/ControllerEntryScreen.java`, `ui/DemoRoute.java` | `bash scripts/check-android.sh navigation`; confirm each launcher option, rotate and Back on QA device |
| Live login, wrong Market totals, Inbox, Owner AI, Settings display | Active [Controller web source](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-web), or [Market datastore](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/tree/main) | Compare direct hosted Controller in Chrome vs Android. If both fail, fix web/backend; no duplicate Android catalog. |
| Live Controller works in Chrome but not Android | `controller/LiveControllerActivity.java`, `ControllerNavigation.java`; Android WebView version/network | Device reproduction; compare fixed HTTPS origin and explicit external browser confirmation. Never bypass TLS, add a JS bridge or extend allowed origins to debug. |
| Login verification link opens browser | Existing independent mail/browser auth flow | Verify account in browser and then sign in on Android; not a native deep-link bug. |
| XLSX import/download / backup picker | `LiveControllerActivity.java`, Controller web spreadsheet/backup page | Test user-selected file on QA device; Browser button fallback for unsupported MIME. No broad storage permission. |
| Legacy native login/RPC errors | `online/data/AuthSession.java`, `RpcClient.java`, `SupabaseTransport.java` | Legacy JVM suite with synthetic fixture; verify Main API permissions and endpoint identity, no actual token logging. |
| Legacy stock/payment/order mismatch | `online/data/OrderRepository.java`, `online/domain/OrderRequestKey.java`, active Main backend RPC | JVM regression + matching isolated SQL fixture. Do not mutate production records or conflate with Market. |
| Native product photo upload | `online/data/ProductPhotoRepository.java`, `online/media/CloudPhoto.java`, picker in `online/ui/CloudActivity.java` | Synthetic picker test; keep read/upload authenticated and bucket private. |
| Offline sample data issue | `data/DemoStore.java`, the relevant `ui/*Screen.java` / XML | Disposable offline demo, no live account. |
| SDK/JDK/resource compilation | `app/build.gradle`, wrapper, `AndroidManifest.xml`, `res/` | Use standard Gradle and matching SDK. `scripts/check-android.sh sdk` validates unsigned packaging; not release signing. |
| App install conflicts | Package ID/signing certificate/version code, not business logic | Production signer must match existing app; use separate QA ID if needed. Do not uninstall someone else's app to force update. |

## Maintenance discipline

1. Determine which mode failed: Live Controller, legacy native Main or local offline demo.
2. Find the corresponding module in [architecture](architecture.md). Avoid changing both native and web code just because they are in the same repository.
3. Reproduce with sample data on a local isolated fixture. Run the smallest relevant test first, then `scripts/check-android.sh all` and normal Gradle.
4. Keep old public API routes, device preferences, package ID, signing continuity and authorization intact. If a production change is needed, separate code review from deployment; do not rerun historical migration scripts.
5. Report what actually passed (JVM, SDK, browser, or device) and what remains unverified. Never present an unsigned package check as a phone test or a QA artifact as a production release.
