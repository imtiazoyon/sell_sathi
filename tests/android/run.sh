#!/usr/bin/env bash
# Run in repo root or any directory; needs a JDK and JVM org.json jar (not Android stubs).
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
: "${JSON_JAR:?Set JSON_JAR to org.json:json:20240303 jar}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
src="$root/app/src/legacy/java/com/salessathi/frontend/online"
mapfile -d '' -t java_sources < <(find "$src/data" "$src/domain" -name '*.java' -print0)
javac -encoding UTF-8 --release 8 -cp "$JSON_JAR" -d "$work" \
  "${java_sources[@]}" "$root/tests/android/CloudStructureTest.java"
java -cp "$work:$JSON_JAR" com.salessathi.frontend.online.data.CloudStructureTest
