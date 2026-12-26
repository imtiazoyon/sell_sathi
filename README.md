# SalesSathi — Android client

**Branch:** `salessathi-android-online`  
**Production application ID:** `com.salessathi.frontend`  
**Stack:** Java 8 source, Android XML, SDK Platform 35, Android 8+ (minSdk 26), Gradle wrapper 8.9, AGP 8.7.3.

Open this repository root (the folder with `settings.gradle`) in Android Studio.

## Which part should I change?

This branch maintains the Android application. The launcher offers three intentionally separate modes:

| Mode | Source of data & code |
| --- | --- |
| **Live Controller (preferred)** | Secure native WebView opens the [current hosted Controller](https://sell-sathi.imtiazahmedoyon.workers.dev/). The Controller connects to the Market via its own verified login. No separate Android catalog or duplicate business data. |
| Legacy native online | Native Java/XML screens and repositories call the **main** SalesSathi Supabase shop API. They do not represent the connected Market. |
| Offline demo | Device-local sample data in `DemoStore`. No online access, real order, or payment. |

The Live Controller is a shared hosted UI, **not** a separate native implementation of every Phase 1–4 feature. To change that UI, use the active [Controller web branch](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-web). To change the storefront or authoritative Market schema, use the separate [E-commerce repository](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/tree/main). Never publish the archived `web/` files from this Android branch as the active Controller.

## Repository layout

```text
app/
  build.gradle
  src/main/
    AndroidManifest.xml
    java/com/salessathi/frontend/
      MainActivity.java       launcher and offline shell
      controller/             shared hosted Controller entry and WebView security
      ui/                     offline demo screens, named routes and shared widgets
      data/                   offline demo state
      online/
        ui/                   legacy native online screens + navigation
        domain/               validation, money, request keys, local Agent logic
        data/                 independent auth/session, RPC and repositories
        media/                image processing
    res/
      layout/                 individual screen XML
      drawable/               visual assets
      values/                 styles and theme
backend/                      historical Main API SQL and test snapshots
web/                          historical browser-client snapshot (not production)
docs/android/                 architecture, setup, QA, troubleshooting
tests/android/                device-independent JVM/SDK checks and historical fixture
scripts/check-android.sh      one validation entrypoint
gradle/                       pinned wrapper; use it for standard builds
```

Start with [architecture and feature map](docs/android/architecture.md), then [development and testing](docs/android/development.md). See [troubleshooting](docs/android/troubleshooting.md) for the fastest route to a bug. [ANDROID_ONLINE.md](ANDROID_ONLINE.md) remains a compatibility entrypoint.

## Quick check

```sh
./gradlew assembleDebug
# Pure JVM navigation, no network:
bash scripts/check-android.sh navigation
# Full local native JVM checks:
JSON_JAR=/path/to/json-20240303.jar bash scripts/check-android.sh jvm
# Actual Android resources, Java and DEX validation, unsigned only:
ANDROID_HOME=/path/to/sdk bash scripts/check-android.sh sdk
```

Android Studio/Gradle is the normal build. Standalone SDK checks are not release signing or phone/emulator smoke tests. Use the production signing key only in the owner's authorized release workflow; local QA builds must remain separate. Keep tokens, signing material, real customer data and downloaded APKs out of Git.
