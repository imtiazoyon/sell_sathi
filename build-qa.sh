#!/usr/bin/env bash
# Equivalent Linux native QA build recipe. No keys, passwords or account data included.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
: "${ANDROID_HOME:?Set ANDROID_HOME to Android SDK 35}"
: "${ECJ_JAR:?Set ECJ_JAR to ecj-3.38.0.jar}"
: "${JSON_JAR:?Set JSON_JAR to json-20240303.jar}"
: "${WEBRTC_AAR:?Set WEBRTC_AAR to pinned WebRTC Android AAR}"
: "${KOTLIN_HOME:?Set KOTLIN_HOME to Kotlin 2.1.21 standalone compiler}"
test -x "$KOTLIN_HOME/bin/kotlinc"
KOTLIN_STDLIB="$KOTLIN_HOME/lib/kotlin-stdlib.jar"
test -f "$KOTLIN_STDLIB"
: "${R8_JAR:?Set R8_JAR to official R8 8.6.17.jar for Kotlin metadata compatibility}"
echo "e54ccdef1287768e6d9a514d3eb2e076b02c290a26a08e5166684fa4a83a01aa  $R8_JAR" | sha256sum -c -
echo "a7fce0bd117e52e7dcf5f89a8a706ff4b7c03fb54f496fb404a03f87b215e343  $WEBRTC_AAR" | sha256sum -c -
TOOLS="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}"
if [[ ! -x "$TOOLS/aapt2" ]]; then TOOLS="$ANDROID_HOME/build-tools/android-15"; fi
PLATFORM="$ANDROID_HOME/platforms/android-35/android.jar"
OUT="${OUT:-$ROOT/qa-build}"
PACKAGE="${QA_PACKAGE:-com.salessathi.frontend.controllerqa.v10}"
[[ "$PACKAGE" == com.salessathi.frontend.controllerqa.* ]] || { echo "Use a separate Controller QA package."; exit 1; }
[[ ! -e "$OUT/aligned.apk" ]] || { echo "Use a fresh OUT directory."; exit 1; }
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$OUT/jvm" "$OUT/webrtc" "$OUT/pack/lib"
OUT="$(cd "$OUT" && pwd)"
cd "$ROOT"
unzip -q "$WEBRTC_AAR" -d "$OUT/webrtc"
cp -r "$OUT/webrtc/jni/"* "$OUT/pack/lib/"
NATIVE=app/src/main/java/com/salessathi/frontend/nativeapp/data
mapfile -d '' -t KOTLIN_SOURCES < <(find app/src/main/java -name '*.kt' -print0)
mapfile -d '' -t JVM_KOTLIN_SOURCES < <(find app/src/main/java -name '*.kt' ! -name SessionVault.kt ! -name NativeAudioRoute.kt ! -name MarketPhoto.kt ! -name NativeViews.kt ! -name NativeDesign.kt ! -name LoginScreen.kt ! -name AgentScreen.kt ! -name NotificationScreen.kt ! -name RestockScreen.kt ! -name HomeScreen.kt ! -name OrdersScreen.kt ! -name AutomationScreen.kt ! -name NativeControllerCalls.kt ! -name CouponScreen.kt ! -name FinanceScreen.kt ! -name SecurityScreen.kt ! -name BulkScreen.kt ! -name ProductsScreen.kt ! -name SettingsScreen.kt ! -name InboxScreen.kt ! -name NativeControllerActivity.kt -print0)
"$KOTLIN_HOME/bin/kotlinc" -jvm-target 1.8 -classpath "$JSON_JAR" -d "$OUT/jvm" "${JVM_KOTLIN_SOURCES[@]}"
java -jar "$ECJ_JAR" -source 1.8 -target 1.8 -proc:none -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" -encoding UTF-8 -d "$OUT/jvm" tests/android/NativeControllerApiTest.java tests/android/NativeAnalyticsTest.java tests/android/ControllerNavigationTest.java tests/android/SessionSecurityTest.java tests/android/Phase4DashboardTest.java tests/android/CatalogSheetTest.java tests/android/OrderCouponTest.java tests/android/FinanceRestockTest.java tests/android/InboxPolicyTest.java tests/android/ControllerCallPolicyTest.java tests/android/SecurityBackupTest.java tests/android/IntegrationTransportTest.java tests/android/ControllerPolicyInteropTest.java tests/android/ControllerBusinessInteropTest.java tests/android/NativeTransportInteropTest.java
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" NativeControllerApiTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" NativeAnalyticsTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" ControllerNavigationTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" SessionSecurityTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" Phase4DashboardTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" CatalogSheetTest "$OUT/catalog-test.xlsx"
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" OrderCouponTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" FinanceRestockTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" InboxPolicyTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" ControllerCallPolicyTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" SecurityBackupTest "$OUT/recovery-test.encrypted.json"
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" IntegrationTransportTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" ControllerPolicyInteropTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" com.salessathi.frontend.nativeapp.ui.ControllerBusinessInteropTest
java -cp "$OUT/jvm:$JSON_JAR:$KOTLIN_STDLIB" NativeTransportInteropTest
python tests/check_transport_routes.py
sed 's/<manifest /<manifest package="com.salessathi.frontend" /' app/src/main/AndroidManifest.xml > "$OUT/AndroidManifest.xml"
"$TOOLS/aapt2" compile --dir app/src/main/res -o "$OUT/resources.zip"
"$TOOLS/aapt2" link -I "$PLATFORM" --manifest "$OUT/AndroidManifest.xml" --java "$OUT/gen" -A app/src/main/assets --min-sdk-version 26 --target-sdk-version 34 --version-code 100 --version-name 1.0.0-controller-qa --rename-manifest-package "$PACKAGE" -o "$OUT/resources.apk" "$OUT/resources.zip"
mapfile -d '' -t SOURCES < <(find app/src/main/java "$OUT/gen" -name '*.java' -print0)
"$KOTLIN_HOME/bin/kotlinc" -jvm-target 1.8 -classpath "$PLATFORM:$OUT/webrtc/classes.jar" -d "$OUT/classes" "${KOTLIN_SOURCES[@]}" "${SOURCES[@]}"
java -jar "$ECJ_JAR" -source 1.8 -target 1.8 -proc:none -bootclasspath "$TOOLS/core-lambda-stubs.jar:$PLATFORM" -classpath "$OUT/classes:$KOTLIN_STDLIB:$OUT/webrtc/classes.jar" -encoding UTF-8 -d "$OUT/classes" "${SOURCES[@]}"
(cd "$OUT/classes" && zip -qr ../classes.jar .)
java -cp "$R8_JAR" com.android.tools.r8.D8 --lib "$PLATFORM" --min-api 26 --output "$OUT/dex" "$OUT/classes.jar" "$KOTLIN_STDLIB" "$OUT/webrtc/classes.jar"
cp "$OUT/resources.apk" "$OUT/unaligned.apk"
(cd "$OUT/dex" && zip -q "$OUT/unaligned.apk" classes*.dex)
(cd "$OUT/pack" && zip -q -0 -r "$OUT/unaligned.apk" lib)
"$TOOLS/zipalign" -P 16 4 "$OUT/unaligned.apk" "$OUT/aligned.apk"
"$TOOLS/zipalign" -c -P 16 4 "$OUT/aligned.apk"
"$TOOLS/aapt" dump badging "$OUT/aligned.apk" > "$OUT/badging.txt"
grep -F "package: name='$PACKAGE'" "$OUT/badging.txt"
grep -F 'launchable-activity: name=' "$OUT/badging.txt" | grep -F 'com.salessathi.frontend.nativeapp.ui.NativeControllerActivity'
"$TOOLS/dexdump" "$OUT/dex/classes.dex" > "$OUT/dex.txt"
! grep -q "Landroid/webkit/WebView;" "$OUT/dex.txt"
for abi in arm64-v8a armeabi-v7a x86 x86_64; do unzip -Z1 "$OUT/aligned.apk" | grep -Fx "lib/$abi/libjingle_peerconnection_so.so"; done
grep -F "android.permission.ACCESS_NETWORK_STATE" "$OUT/badging.txt"
grep -F "android.permission.RECORD_AUDIO" "$OUT/badging.txt"
if [[ -n "${QA_KEYSTORE:-}" || -n "${QA_PASS_FILE:-}" || -n "${QA_KEY_ALIAS:-}" ]]; then
  : "${QA_KEYSTORE:?Set QA_KEYSTORE}"
  : "${QA_PASS_FILE:?Set QA_PASS_FILE}"
  : "${QA_KEY_ALIAS:?Set QA_KEY_ALIAS}"
  APK="$OUT/SalesSathi-Controller-Native-QA-v1.0.0.apk"
  "$TOOLS/apksigner" sign --ks "$QA_KEYSTORE" --ks-key-alias "$QA_KEY_ALIAS" --ks-pass "file:$QA_PASS_FILE" --out "$APK" "$OUT/aligned.apk"
  "$TOOLS/apksigner" verify --verbose --print-certs "$APK"
  "$TOOLS/zipalign" -c -P 16 4 "$APK"
  sha256sum "$APK"
else
  echo "Unsigned aligned APK: $OUT/aligned.apk (validation only; requires approved QA signing before installation)."
fi
