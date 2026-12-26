# SalesSathi Controller — Native Android

Native Android owner application using Java and separate XML screens. The launcher is
`NativeControllerActivity`. No WebView or HTML runs in this APK. The existing live
SalesSathi Controller and independent SalesSathi Market backends remain unchanged.

## Open in Android Studio
Open this repository root (contains `settings.gradle`). Use Android SDK 35, JDK 17+
and the pinned Gradle wrapper. Run `./gradlew assembleDebug` or Run on a connected
Android 8+ device. Do not commit local.properties, passwords, keystores or APKs.

## Source map
- `app/src/main/java/com/salessathi/frontend/nativeapp/ui/`: separate screen controllers.
- `app/src/main/res/layout/`: separate editable XML screen layouts.
- `nativeapp/data/ControllerApi.java`: two independently authenticated Supabase
  projects, role checks, request payloads and approval guard.
- `nativeapp/data/HttpsTransport.java`: fixed HTTPS endpoints and public keys.
- `nativeapp/data/SessionVault.java`: Android Keystore encrypted session storage.
- `nativeapp/media/MarketPhoto.java`: local gallery photo compression.
- `app/src/legacy/`: historical native pilot, offline demo and WebView launcher
  source retained, **not registered or compiled** in the new app.
- `backend/`, `web/`: historical companion snapshots; not deployed from Android.
- `tests/android/`: native and preserved historical tests.

## Current native release scope
Owner sign-in, verified owner shop selection, separately authenticated Market admin
with matching verified email, Home metrics, product search/add/edit/visibility/variant
and gallery photo selection, sample order list and guarded state changes, website
Inbox/history/Human reply and AI attribution, Owner Agent chat and explicit
approval, website settings, AI Instructions, finance/usage summaries, notifications,
coupon list and logout.

The Market database is authoritative. No sample orders, customers, or passwords
are hardcoded. Payments and delivery remain simulations. Real Meta/Instagram/WhatsApp
connections are pending. No new schema, worker, secret or billing is required.

## Not full web feature parity
Advanced bulk spreadsheet import/export, encrypted backup export, cost/expense editing,
staff administration, second-store onboarding, native invoice export, full customer
history and channel management are not implemented in this first native release.
The website remains available independently; the APK is not a web wrapper.
Password reset opens the existing HTTPS site in the system browser.

## Tests
`JSON_JAR=/path/to/json.jar bash tests/android/native.sh` for a synthetic API
contract test with no real account or network. `ANDROID_HOME=/path/to/sdk bash
tests/android/validate-apk.sh` validates actual SDK resources, Java/DEX and package.
For a normal build use Gradle. Physical device and authenticated production acceptance
are still required; the cloud environment could not download the Gradle distribution.
See [native screen map and device test](docs/android/native-v1.md).
