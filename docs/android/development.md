> Historical pilot documentation. For the active Native v1 application, see docs/android/native-v1.md.

# Android build, validation and device QA

## Standard developer build

1. Open the repository root in Android Studio. Use JDK 17 or 21, Android SDK Platform 35 and Build Tools 35.0.0.
2. Use the pinned Gradle 8.9 wrapper and AGP 8.7.3. No new runtime library is needed.
3. Run `./gradlew assembleDebug` on macOS/Linux, or `gradlew.bat assembleDebug` from Windows terminal. Android Studio can run the same Gradle task.
4. The debug output is `app/build/outputs/apk/debug/app-debug.apk`. A debug APK need not match the owner's existing release signer. Do not overwrite an existing install unless application ID and signing certificate match.

Do not commit `local.properties`, signing keys, access tokens, passwords, exported customer data, APKs or generated build outputs. Production release signing remains with the owner's authorized private key. No credentials or Play Store action are needed for local validation.

## Local checks

Run scripts from the root (or invoke their absolute paths). Bash is needed for these helpers; on Windows use Git Bash or WSL with the corresponding JDK/SDK paths. Each command uses disposable local fixtures, not live accounts.

| Command | Coverage / prerequisites |
| --- | --- |
| `bash scripts/check-android.sh help` | Lists validation groups |
| `bash scripts/check-android.sh navigation` | Pure JVM: offline named route restore/tab contract and exact-origin live WebView URL/blob safety. Standard JDK only. |
| `JSON_JAR=/path/to/json-20240303.jar bash scripts/check-android.sh jvm` | Both navigation suites plus `tests/android/CloudStructureTest.java`: native repositories, validation, auth and order logic. Requires pinned `org.json:json:20240303` JVM jar from Maven Central; not Android stubs. |
| `ANDROID_HOME=/path/to/sdk bash scripts/check-android.sh sdk` | Existing `tests/android/validate-apk.sh`: Android resources, Java, DEX, package/manifest identities and alignment, unsigned only. Requires installed JDK and SDK tools. |
| `JSON_JAR=/path/to/json-20240303.jar ANDROID_HOME=/path/to/sdk bash scripts/check-android.sh all` | All above checks, no deployment or device install. |

Standalone SDK validation is a fallback, not an installable production build or Gradle release. The source preserves its application ID and version code; the test APK can be signed separately under a different ID for QA only. Existing QA package `com.salessathi.frontend.validation` is intended to coexist with the production app and uses a separate test certificate. Do not use that key as production signing material.

The cloud validation environment previously used an ECJ compiler fallback with an installed JRE and official Android SDK tools. A standard JDK/Gradle build and actual phone validation are still required before a production release. No emulator or physical phone execution was established by the standalone SDK tests.

### Historical cross-client fixture

`tests/android/cross-client.mjs` compiles the Java native repository layer and uses a local isolated PGlite SQL database + fake auth + the **historical** Main web UI. It covers stock/payment/cancellation sync and a synthetic receive-only Messenger event. It requires the old compatible web checkout (the historical four-asset UI using `live.html`, `live.js`, `agent.js`, `messenger-inbox.js` and legacy `[data-page=orders]` Main screen), not today's modular Controller. The current Controller has independent Market connect, routes and auth boundaries; its current suite is in the active `salessathi-web` branch. Do not report this legacy fixture as current hosted Controller sync or a device test.

If running historical compatibility work with a matching checkout, pin the fixture dependencies and use a disposable checkout:

```sh
npm install --no-save --package-lock=false @electric-sql/pglite@0.6.4 playwright@1.62.1 @sparticuz/chromium@158.0.1
JSON_JAR=/path/to/json-20240303.jar WEB_ROOT=/path/to/matching-legacy-main-web node tests/android/cross-client.mjs
```

The fixture aborts non-local traffic. The other unit/PGlite/browser tests under `tests/` cover the archived Main web pilot's business Agent and photo storage; the active web branch has the current tests. See [test index](../../tests/README.md).

## Real device smoke test (not completed by package checks)

Use a disposable/emulator snapshot or an authorized test device, with a test account and sample data. No genuine order/fulfillment/payment; do not edit live inventory just for QA.

### Live Controller
- Cold launch, choose Live Controller; log in with a verified Controller account, connect the separate authorized Market administrator and compare product/stock counts with the hosted web UI. Try unauthenticated/unauthorized account behavior.
- Review approved sample product, orders, Inbox alignment/timer/labels, Owner AI approval, Settings finance and AI usage. Confirm the same source of truth, no fallback old inventory.
- Rotate and use Back; confirm correct navigation and expected session recovery. Disconnect network; verify error, not cached legacy data.
- Try XLSX import/export picker and same-origin download; verify denied external redirects and supported user-controlled browser fallback. Use the independent browser for encrypted `.ssbackup` download/validation if WebView cannot handle it.
- Verify website logout and Close semantics. Email verification/recovery opens the system browser; return to Android and sign in. No token is forwarded between sessions.

### Native legacy Main mode
- Open the legacy option, use a separate verified Main test account. Rotate during login/photo picker and check that no stale picker targets another product.
- Create a purely synthetic shop/product stock 3, photo, order qty 2, confirm stock 1, record sample payment, compare with historical Main/legacy local data, cancel and verify stock restores and recorded revenue reverses. Data is **not** connected Market.
- Check native Agent output and mapped receive-only Messenger history (where configured); do not transmit actual messages.

### Offline demo
- Enter explicitly; name shop, edit a product, check channels/chat, confirm a sample order and stock, record sample payment, finish checklist. Back returns to the launcher; named routes retain Bundle IDs.
