# SalesSathi modernization — Native Android stage 4 (QA only)

This is a mixed Java/Kotlin source migration, not a converted full app or a released APK.
The old QA version and production web branches stay unchanged. XML layouts and permissions are retained.

## What's converted
- AudioRoutePolicy is a Kotlin object using `const val` and `@JvmStatic` for compatibility with all existing Java callers: verified route selection, active/foreground proximity checks and truthful route labels.
- Kotlin 2.1.21 standalone compiler is used by the Linux manual build; on the Controller Gradle project the Kotlin Android plugin is pinned to the same version and JVM target remains Java 8.
- Existing JVM policy tests validate the Kotlin class through Java. Manual APK builds use separate unsigned outputs for technical acceptance. No signer or real account data is included.

## Stage 4 — call policy migration
- HumanCallPolicy is now Kotlin, preserving the Java static API, server deadline, caller/winner identity, exact thread scope and audio-only SDP guard.
- Existing Java screen callers and XML stay intact; mixed Kotlin/Java compilation resolves source-level Java dependencies before ECJ emits Java classes.

## Build
Download the standalone compiler from the official JetBrains release and set `KOTLIN_HOME` to its extracted `kotlinc` directory. Set R8_JAR to the pinned compatible [Google Maven R8 8.6.17 jar](https://dl.google.com/dl/android/maven2/com/android/tools/r8/8.6.17/r8-8.6.17.jar). The SDK 35 bundled D8 8.6.2-dev produced Kotlin 2.1 metadata warnings, so the migration build intentionally uses D8 from the pinned R8 jar instead. Retain the existing SDK 35 toolchain and approved QA signer setup from the README. Market manual build additionally supports `QA_UNSIGNED_ONLY=1` for validation without signing.

## Next gates
Convert pure policies and data classes first, then transport/session/repository, navigation, XML-backed screens, lifecycle and WebRTC audio with hardware tests. Native AI remains disabled until its separate safety/backend review. An unsigned build is not the installable, delivered QA app. Keep the existing package and signing compatibility until the final coordinated release.

## Stage 9 — Controller native identity, routing and business policies

Nine additional pure data/navigation classes now use Kotlin while retaining
the Java method/field contracts: SessionRecord, TransportPolicy,
ControllerNavigation, InboxPolicy, MarketNotices, DashboardMetrics,
StaffPolicy, OrderPolicy and CouponPolicy. The encrypted vault, HTTPS
transport, ControllerApi, Android activity/XML and real device integration
are still the existing implementations. Kotlin SessionRecord preserves
the bounded v1/v2 schema, strips extraneous data, and rejects invalid
tokens and shop identity. Both original exact RPC allowlist sets remain
unchanged (4 Main, 30 Market), including the native writer exclusions.
Back/navigation is still independent of logout.

The scoped inbox receipts/cursors, privacy-minimal grouped notices, exact
monthly totals, optimistic order state checks, explicit return choice,
Bengali coupon input and read-only staff payload keep their existing
contracts. The Java interoperability regression runs against the previous
Stage 4 Java implementations and the new Kotlin classes, in addition to the
existing twelve JVM suites and exact transport route check. Manual build
compiles Kotlin first with the existing Java API/analytics source signatures,
then the Java screens. No signed APK, physical device/audio validation,
service activation or production mutation is part of this stage.
