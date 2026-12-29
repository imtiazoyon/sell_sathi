# SalesSathi Controller Native QA v0.8.0 — exact source snapshot

This private source-only archive preserves the Java/XML Controller used to build the delivered `SalesSathi-Controller-Native-QA-v0.8.0.apk`.

- Upstream repository: imtiazoyon/sell_sathi
- Upstream branch: salessathi-android-native
- Upstream source commit: f881c563aa0a008cd7e606916a67456b495425ce
- Local native QA additions: three order groups, 7/30/90-day paid-unit comparison chart, existing Human/AI call history metadata, encrypted saved-session retry, and separate QA app label.
- Delivered APK package: `com.salessathi.frontend.controllerqa.v08`
- Launcher: `com.salessathi.frontend.nativeapp.ui.NativeControllerActivity`
- Version code: 8; version name: 0.8.0-native-controller-qa; min SDK 26 (Android 8), target SDK 34; SDK 35 compile/link.
- Delivered APK SHA-256: a17fa1ce166c4c07380e101393943d1215cb4b4bee6de44584413117e36d9d90
- QA signing certificate SHA-256: 5f1a66a165c6a2b722d994c6d0a11b07d6bfaf830735685ec193a22b768c1b59

## Build and validate

The APK was built without Gradle (the build environment was a JRE-only cloud computer), using the checked Android SDK 35 platform, official Android Build Tools 35, ECJ, D8, zipalign and apksigner. The archive includes the exact compiled Java/XML and synthetic contract tests, the original Gradle project entry files, and an equivalent manual build recipe, `build-qa.sh`.

Use a JRE 17+ (the tested JRE was OpenJDK 21), unzip, zip, Python, and the following externally obtained dependencies:

| Dependency | Trusted download (used at build time) | SHA-256 of downloaded archive |
|---|---|---|
| Android SDK Build Tools 35.0.0 Linux | https://dl.google.com/android/repository/build-tools_r35_linux.zip | bd3a4966912eb8b30ed0d00b0cda6b6543b949d5ffe00bea54c04c81e1561d88 |
| Android 35 SDK platform | https://dl.google.com/android/repository/platform-35_r02.zip | 0988cacad01b38a18a47bac14a0695f246bc76c1b06c0eeb8eb0dc825ab0c8e0 |
| ECJ 3.38.0 | https://repo.maven.apache.org/maven2/org/eclipse/jdt/ecj/3.38.0/ecj-3.38.0.jar | 97c566b120009c203a2fc8b291f4a9adbc171cf1ccb70f06f6b4e1828c00ce8e |
| JVM org.json 20240303 | https://repo.maven.apache.org/maven2/org/json/json/20240303/json-20240303.jar | 3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed |

After installing/extracting the SDK (Build Tools folder may be named `35.0.0` or `android-15`), run in a Linux shell:

    ANDROID_HOME=/path/to/sdk \
      ECJ_JAR=/path/to/ecj.jar JSON_JAR=/path/to/json.jar \
      bash build-qa.sh

This runs the JVM synthetic tests, compiles native resources and Java to DEX, builds/aligs the APK, validates manifest/launcher/package/no WebView, and outputs an unsigned QA package unless explicit signing inputs are provided. If signing with an authorized QA keystore, set absolute `QA_KEYSTORE`, `QA_PASS_FILE` (single line keystore password, permission 0600), and `QA_KEY_ALIAS`. The exact earlier QA private key is intentionally not included. A key different from the delivered QA certificate cannot update that installed package; use a distinct QA package via `QA_PACKAGE` or uninstall only the old QA app with the user's knowledge. Do not use this key or package for public-store releases. Never archive a signing key or password.

The original `app/build.gradle` intentionally remains byte-for-byte as compiled at this snapshot. Its default applicationId is the older app identity; the manual build adds the QA suffix using AAPT2 `--rename-manifest-package`. If using Android Studio/Gradle, explicitly use the QA package in a separate local build configuration before installing; default assembleDebug is not the delivered QA identity. The native Java package and namespace must remain `com.salessathi.frontend`.

## Scope and verification

This is a genuine native APK: no browser/WebView in compiled Java; only INTERNET permission; cleartext disabled and Android Keystore encrypted session storage. Existing verified-owner + separately verified Market-admin account authentication, live catalog/products/photos/variants, sample order actions, text Inbox, call metadata, Owner Agent, AI Instructions and settings are wired to existing permission-checked HTTPS APIs. The archive contains only public/publishable Supabase identifiers from the existing Android client, **no private credentials, service keys, sessions, customer records, signing key or build outputs**. No production service/DB/repository changed while making this QA build.

Native phone calls, native microphone/speaker/proximity, full advanced web parity and real authenticated physical Android acceptance remain unimplemented/unverified. Calls still require the website. Payment/courier remain sample-only. Build, signature/zipalign/package/DEX checks and synthetic API/sales/order tests passed for the delivered APK. A physical phone is still required to test installation, session recovery and sample-order/product/chat workflows. See `SOURCE_SHA256SUMS.txt` for exact source-file hashes.

Historical backend/frontend snapshots and legacy Android app sources are deliberately excluded: they were not compiled into the native APK and are unnecessary to rebuild it. Do not redeploy production from this source archive.
