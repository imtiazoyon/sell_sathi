#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
src="$root/app/src/legacy/java/com/salessathi/frontend/controller"
javac -encoding UTF-8 --release 8 -d "$work" "$src/ControllerNavigation.java" "$root/tests/android/ControllerNavigationTest.java"
java -cp "$work" com.salessathi.frontend.controller.ControllerNavigationTest
