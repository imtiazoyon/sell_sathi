#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
: "${JSON_JAR:?Set JSON_JAR to JVM org.json jar}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
javac -encoding UTF-8 --release 8 -cp "$JSON_JAR" -d "$work" \
 "$root/app/src/main/java/com/salessathi/frontend/nativeapp/data/ControllerApi.java" \
 "$root/tests/android/NativeControllerApiTest.java"
java -cp "$work:$JSON_JAR" NativeControllerApiTest
