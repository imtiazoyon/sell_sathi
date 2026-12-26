#!/usr/bin/env bash
# No automatic installs, deployments, live credentials or signing.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

usage() {
  cat <<'HELP'
Usage: scripts/check-android.sh [navigation|jvm|sdk|all|help]

  navigation  Offline demo and secure Controller navigation (JDK only).
  jvm         Navigation plus legacy Main API/data/domain tests (default).
              Set JSON_JAR to org.json:json:20240303, a JVM jar, not android.jar.
  sdk         Unsigned Android resource/Java/DEX/package validation.
              Set ANDROID_HOME to SDK 35 platform + 35.0.0 build tools.
  all         JVM regression and unsigned SDK validation.
  help        Show this guide.

All tests use local fixtures. The SDK check does not sign or install an APK.
For a normal Gradle debug build: ./gradlew assembleDebug
See docs/android/development.md for Windows instructions, device testing and
the limits of the historical cross-client browser fixture.
HELP
}

navigation() {
  bash tests/android/demo-navigation.sh
  bash tests/android/controller-navigation.sh
}

jvm() {
  : "${JSON_JAR:?Set JSON_JAR to org.json:json:20240303 jar; see docs/android/development.md}"
  navigation
  bash tests/android/run.sh
  bash tests/android/native.sh
}

sdk() {
  : "${ANDROID_HOME:?Set ANDROID_HOME to an installed Android SDK}"
  bash tests/android/validate-apk.sh
}

case "${1:-jvm}" in
  navigation) navigation ;;
  jvm) jvm ;;
  sdk) sdk ;;
  all) jvm; sdk ;;
  help|-h|--help) usage ;;
  *) usage >&2; exit 2 ;;
esac
