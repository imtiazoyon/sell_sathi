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

## Controller phase 4 mobile integration (version 0.6)

The launcher now offers **লাইভ Controller খুলুন** as the primary action. This
opens the exact hosted SalesSathi Controller as a top-level Android WebView.
Products, stock, orders, inbox, Agent, notification, business settings and
Website Connections are therefore the same live UI and data as the web
Controller, rather than a second native implementation or a copied catalog.
The user signs in through the current Controller website and independently
connects the verified Market administrator via its existing flow. The native
legacy account/session is never forwarded. Current production release:
https://sell-sathi.imtiazahmedoyon.workers.dev/.

The prior native Java/XML online shop client and old offline demo remain in
**পুরোনো আলাদা মোড**. Their main-shop/local data is NOT the connected Market.
No old records are deleted or silently merged. New Java source is separated
under `controller/`: URL policy, launcher, and live Activity. XML layouts remain
separate. Existing legacy business/domain/repository code is unchanged.

### Authentication and security

- Only the fixed HTTPS Controller host (default HTTPS port) is accepted inside
  the WebView. External HTTPS navigation requires a user click and confirmation
  and opens in a regular browser; the app forwards no login token, headers,
  cookies or other account state. Non-HTTPS, file, content, javascript,
  arbitrary intent schemes and redirects to external hosts are blocked.
- TLS errors are cancelled, no WebView JS interface is installed, mixed
  content/file URL/universal file access and third-party cookies are disabled.
  JavaScript and DOM storage are enabled for the trusted Controller; WebView
  debugging and autofill disabled. Native code does not read auth tokens.
- Website email verification/reset links received in the mail app are opened
  by the system browser, not by a broad Android deep-link handler. After
  verification/recovery, return to the Android app and use the standard login
  with verified account. Browser and app sessions are separate.
- Use the website's Settings Logout to revoke the remote session; the native
  Close action only clears the embedded local session and browsing/cache data.
  A process restart requires login again. Rotation preserves the active page.
- The native Browser button opens the same Controller in a regular browser,
  with its own independent session. If the updated WebView does not support a
  file operation, use Browser and sign in there. In particular encrypted
  `.ssbackup` exports and other unsupported MIME types are intentionally
  left to the regular browser; no general-purpose blob or native JS bridge
  is exposed. Same-origin .xlsx export has a strictly bounded ZIP/MIME-checked
  capture of the specific download blob and explicit Android Create Document
  flow. User-selected content-provider files only; no broad storage permission.
  Android file input/export callbacks still need device smoke testing.
- Microphone and camera WebView permission requests are denied; AI voice and
  social-channel integration are separate features. Interrupted connections
  show an error, not the old catalog.

### Validation and device handoff

`tests/android/controller-navigation.sh` tests exact-origin URL policy
including malicious origin suffixes, userinfo, non-HTTPS schemes, alternate
ports, external browser checks and blob restrictions. The previous
`tests/android/run.sh` still exercises the unchanged legacy Java repositories,
roles, auth and data logic.

A full Android SDK 35 validation compiles actual resources, Java and DEX and
checks package/manifest and alignment using official Google Android SDK tools
(`tests/android/validate-apk.sh`). In the cloud validation environment, a
pinned Eclipse ECJ compiler was used because only the system JRE, not javac,
was available; no dependency was added to the application. This is not a
standard Gradle release build. Gradle wrapper is aligned with AGP 8.7.3 on
Gradle 8.9, but Android Studio/normal Gradle build should still run before
production signing.

A QA-only build can be signed with a separate local test certificate and
`com.salessathi.frontend.validation` application ID to coexist with prior
application. It is not a production update, and must never replace an existing
signed app. The source retains `com.salessathi.frontend` and production
version code 5. Production release signing remains with the owner's existing
private signing key.

On a real Android device verify: launcher -> live Controller login with the
owner's verified account -> Market Connect (separate credential) -> actual
products and stock match web -> view/update an approved sample product ->
order list, Inbox and Owner AI -> phase 2/4 settings -> orientation change and
Back -> explicit website logout. Verify unauthenticated access denied,
different user not authorized, Internet failure shows an error, XLSX import
and export file pickers and separate browser backup. Do not place genuine
customer orders or edit real inventories merely for testing. No physical
Android device/emulator execution is claimed by the cloud validation.
