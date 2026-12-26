#!/usr/bin/env bash
# Pure JVM test: no Android SDK/network or data access.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
javac -encoding UTF-8 --release 8 -d "$work" \
  "$root/app/src/legacy/java/com/salessathi/frontend/ui/DemoRoute.java" \
  "$root/tests/android/DemoRouteTest.java"
java -cp "$work" com.salessathi.frontend.ui.DemoRouteTest
