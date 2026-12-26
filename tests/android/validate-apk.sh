#!/usr/bin/env bash
# Offline validation of actual Android resources, Java compilation and DEX packaging.
# Gradle's assembleDebug remains the normal build; this does not release/sign an update.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
: "${ANDROID_HOME:?Set ANDROID_HOME to an installed Android SDK}"
# This fallback reads the existing simple Gradle configuration, not a second copy.
config="$root/app/build.gradle"
compile_sdk="$(sed -nE 's/.*compileSdk[[:space:]]+([0-9]+).*/\1/p' "$config")"
min_sdk="$(sed -nE 's/.*minSdk[[:space:]]+([0-9]+).*/\1/p' "$config")"
target_sdk="$(sed -nE 's/.*targetSdk[[:space:]]+([0-9]+).*/\1/p' "$config")"
version_code="$(sed -nE 's/.*versionCode[[:space:]]+([0-9]+).*/\1/p' "$config")"
version_name="$(sed -nE "s/.*versionName[[:space:]]+'([^']+)'.*/\1/p" "$config")"
for value in "$compile_sdk" "$min_sdk" "$target_sdk" "$version_code" "$version_name"; do
  [[ -n "$value" ]] || { echo "Read the updated Gradle config before validating."; exit 1; }
done
tools="$ANDROID_HOME/build-tools/$compile_sdk.0.0"
platform="$ANDROID_HOME/platforms/android-$compile_sdk/android.jar"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir "$out/gen" "$out/classes" "$out/dex"
# AGP normally inserts the namespace into the merged manifest.
sed 's/<manifest /<manifest package="com.salessathi.frontend" /' \
  "$root/app/src/main/AndroidManifest.xml" > "$out/AndroidManifest.xml"
"$tools/aapt2" compile --dir "$root/app/src/main/res" -o "$out/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest "$out/AndroidManifest.xml" \
  --java "$out/gen" --min-sdk-version "$min_sdk" --target-sdk-version "$target_sdk" \
  --version-code "$version_code" --version-name "$version_name" \
  ${QA_PACKAGE:+--rename-manifest-package "$QA_PACKAGE"} -o "$out/resources.apk" "$out/resources.zip"
mapfile -d '' -t java_sources < <(find "$root/app/src/main/java" "$out/gen" -name '*.java' -print0)
javac -encoding UTF-8 -source 8 -target 8 \
  -bootclasspath "$tools/core-lambda-stubs.jar:$platform" \
  -d "$out/classes" "${java_sources[@]}"
jar cf "$out/classes.jar" -C "$out/classes" .
"$tools/d8" --lib "$platform" --min-api "$min_sdk" --output "$out/dex" "$out/classes.jar"
cp "$out/resources.apk" "$out/unaligned.apk"
(cd "$out/dex" && zip -q "$out/unaligned.apk" classes*.dex)
"$tools/zipalign" -p 4 "$out/unaligned.apk" "$out/validation-unsigned.apk"
"$tools/zipalign" -c 4 "$out/validation-unsigned.apk"
"$tools/aapt" dump badging "$out/validation-unsigned.apk" > "$out/badging.txt"
grep -F "package: name='${QA_PACKAGE:-com.salessathi.frontend}'" "$out/badging.txt"
grep -F "launchable-activity: name='com.salessathi.frontend.nativeapp.ui.NativeControllerActivity'" "$out/badging.txt"
"$tools/aapt2" dump xmltree --file AndroidManifest.xml "$out/validation-unsigned.apk" > "$out/manifest.txt"
grep -F 'NativeControllerActivity' "$out/manifest.txt"
! grep -q 'LiveControllerActivity' "$out/manifest.txt"
"$tools/dexdump" "$out/dex/classes.dex" > "$out/dex.txt"
for class in nativeapp/ui/NativeControllerActivity nativeapp/ui/LoginScreen nativeapp/ui/HomeScreen nativeapp/ui/InboxScreen nativeapp/ui/AgentScreen nativeapp/ui/OrdersScreen nativeapp/ui/ProductsScreen nativeapp/ui/SettingsScreen nativeapp/data/ControllerApi nativeapp/data/HttpsTransport nativeapp/data/SessionVault; do
  grep -F "Lcom/salessathi/frontend/$class;" "$out/dex.txt" >/dev/null
done
! grep -q "Landroid/webkit/WebView;" "$out/dex.txt"
echo "PASS: Native-only Android SDK "$compile_sdk" resources, Java, DEX and package/manifest alignment (unsigned validation only)."
# Optional copy, for local validation only; never overwrite an existing key or signed APK.
if [[ -n "${VALIDATION_APK_OUT:-}" ]]; then cp "$out/validation-unsigned.apk" "$VALIDATION_APK_OUT"; fi
