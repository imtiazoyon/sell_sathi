# SalesSathi Android online pilot

This branch is the native Java/XML Android client for the **main SalesSathi**
project. The separate e-commerce sandbox and its database are not used here.
The Cloudflare live web client is released from the `salessathi-web` branch,
not this Android branch; the two clients use the same main Supabase API.

## Source map

All Java paths below are relative to `app/src/main/java/com/salessathi/frontend/`.
Static screens are individual XML files under `app/src/main/res/layout/`.
No additional runtime library or Gradle module was introduced.

| Layer | Files / responsibility |
| --- | --- |
| Offline demo | `MainActivity.java`, `ui/*Screen.java`, `data/DemoStore.java`; local preferences stay unchanged. |
| Online shell | `online/ui/CloudActivity.java` (lifecycle, single I/O queue, refresh); `CloudRoute.java` (named navigation destinations); `CloudScreen.java` (shared view/form helpers). |
| Online screens | `online/ui/CloudLoginScreen.java`, `CloudShopScreen.java`, `CloudHomeScreen.java`, `CloudProductsScreen.java`, `CloudOrdersScreen.java`, `CloudAgentScreen.java`, `CloudChannelsScreen.java`; each has its matching `screen_cloud_*.xml`. |
| Composition | `online/data/CloudServices.java` creates one in-memory session, one authenticated RPC client and separate repositories. |
| API and auth | `online/data/CloudConfig.java`, `CloudTransport.java`, `SupabaseTransport.java`, `Json.java`, `AuthSession.java`, `RpcClient.java`. |
| Core repositories | `online/data/ShopRepository.java`, `ProductRepository.java`, `OrderRepository.java`, `AgentRepository.java`; these own RPC endpoint/payload definitions. |
| Product photos | `online/data/ProductPhotoRepository.java` handles private HTTP reads/uploads; `online/media/CloudPhoto.java` compresses Android images before upload. |
| Business rules | `online/domain/OnlineInputs.java` validates product/order inputs; `BanglaMoney.java` formats integer paisa; `OrderRequestKey.java` keeps the current order request key; `AgentInterpreter.java` interprets commands and creates review-only proposals without calling APIs or UI. |
| Regression | `tests/android/CloudStructureTest.java` covers Java data/domain logic; `CrossClientFixture.java` and `cross-client.mjs` run the Java API layer and web UI against the same synthetic local SQL database; no live credentials or data. |

### Dependency direction

UI → domain rules or repository → RPC client → auth session → stateless HTTPS
transport. Repository operations never create their own independent session.
The Agent interpreter can be unit-tested without Android UI or a network.
Keep the publishable key in configuration, never a service-role key.
Do not add actual customer data or credentials to the repository.

### Build and tests

Open the root in Android Studio using JDK 17 or 21, SDK 35 and Gradle 8.9.
Run `./gradlew assembleDebug` or the equivalent Android Studio task.
For standalone JVM regression, use the standard JDK and the pinned
`org.json:json:20240303` jar from Maven Central:

```sh
JSON_JAR=/path/to/json-20240303.jar bash tests/android/run.sh
```

If Gradle dependency access is unavailable, an installed JDK and SDK also allow
`ANDROID_HOME=/path/to/sdk bash tests/android/validate-apk.sh` to validate resource
linking, Java, DEX and unsigned packaging. This is not an installable release.

For the optional cross-client browser test, clone the current `salessathi-web`
branch separately, install the pinned local-only test dependencies, and run:

```sh
npm install --no-save --package-lock=false @electric-sql/pglite@0.6.4 playwright@1.62.1 @sparticuz/chromium@158.0.1
JSON_JAR=/path/to/json-20240303.jar WEB_ROOT=/path/to/salessathi-web node tests/android/cross-client.mjs
```

It runs a synthetic local SQL database and fake auth, creates and pays an order
through the actual Android Java repository, cancels it through the matching web UI,
and verifies Android sees the restored stock and reversed revenue. No hosted network
requests, and no real orders or payment. Headless Linux Chromium is used.

The existing web Agent and product photo unit tests and isolated PGlite tests
under `tests/` verify the corresponding main API contract. To verify the
current deployed web client, use the `salessathi-web` branch separately.

Device smoke test still required: compare the old and new builds in disposable
emulator snapshots or on an authorized test device. Cold-launch, open the offline
demo and every tab, then open Online login and use Back. Rotate during online login
and while the product photo picker is open or cancelled; verify no stale picker
callback targets another product. The previous online Activity also discarded
the in-memory session on recreation, so compare rather than treating an expected
return to Login as a refactor regression. Sign in with a synthetic SalesSathi test account, create
a test shop/product with stock 3, upload a photo, create an order for quantity
2, confirm (stock 1), record received payment, compare the web dashboard on
refresh, cancel (stock restored), and review Agent outputs. The online session
is intentionally memory-only. Keep account, app signing and application ID
unchanged for a real installable update; a locally signed validation APK is
not a replacement for an existing install signed with another key.

Google/OTP provider setup, staff invitations, live social channels, AI model,
release signing, and physical-device/cross-device testing remain separate work.

### Messenger receive-only pilot
Online → Channels → Messenger Inbox: select a conversation to read incoming text, refresh to return to latest threads. Only the authenticated shop's mapped Facebook Page is visible. No outbound reply, Meta credentials, or local message persistence. WhatsApp and Instagram remain unconnected. The backend migration and webhook integration are maintained on salessathi-meta-pilot and salessathi-web; verify actual device and signed APK before distributing an update.
