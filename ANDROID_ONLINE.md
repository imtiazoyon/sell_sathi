> Historical pilot documentation. For the active Native v1 application, see docs/android/native-v1.md.

# Android online developer guide

The Android source is organized by three modes: the current **hosted Controller** (secure WebView), the **legacy native Main API** client, and the separate **offline demo**. Their data/auth sessions are independent. The old browser snapshot in this branch is not the deployed Controller.

The maintained guide is now divided by purpose:

- [Architecture, data boundaries, source file and layout map](docs/android/architecture.md)
- [Standard Gradle build, JVM/SDK checks, QA-only install and physical-device test checklist](docs/android/development.md)
- [Troubleshooting by symptom and responsible module](docs/android/troubleshooting.md)
- [Historical Main backend migration index](backend/migrations/README.md)

This compatibility page is retained so prior links to `ANDROID_ONLINE.md` still work.
