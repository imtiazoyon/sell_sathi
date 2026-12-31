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

## Stage 14 — Controller native business policies

Six more Java implementations are actual Kotlin source:
`AutomationSnapshot`, `FinancePolicy`, `RestockAnalysis`,
`CatalogDraft`, `NativeAnalytics`, and `RequestKey`. Their existing Java
static/instance methods, exposed constants, checked exceptions and nested
data fields retain their JVM contracts. Java callers and the XML screens
remain the same. The build resolves the Java ControllerApi and CatalogSheet
signatures before emitting Kotlin/Java classes.

Original-shop automation retains the verified owner-only rule and bounded
Bangla threshold; Market finance retains exact decimal validation and
unknown-cost handling. Closed Bangladesh date windows do not treat today's
partial orders, ambiguous or future payment times, refund or undated orders
as closed sales. Analytics retains the previous paid-sample chart and tie
ordering. Bulk preview keeps exact current SKU/revision/expected stock,
read-only preview lists, detached payload, field/row limits and formula-like
text rejection. Existing operation fingerprints reuse their UUID on an
uncertain response and generate a new one on change or clear.

`ControllerBusinessInteropTest.java` exercises the same Java caller against
the Stage 9 compiled classes and the new Kotlin implementation. JVM
non-private methods/fields and constructor descriptors were checked across
the six classes and their nested data/enum classes. The full existing
policy tests and unsigned SDK35 build are required acceptance checks.
The bounded CatalogSheet parser, authenticated RecoveryBackup format,
SessionVault, HTTP transport, ControllerApi, Android screens and voice
runtime are not converted in this slice. No key, signer, hosted record,
real integration, installation or production deployment is changed.

## Stage 46 — native HTTPS transport and encrypted session vault
- The actual HttpsTransport and SessionVault implement the original Java contracts in Kotlin. Fixed verified project origins, explicit route/token checks, no redirects, bounded JSON and Android Keystore AES-GCM storage are unchanged.
- The former JVM method descriptors, static fields and checked exceptions remain callable from Java. Direct transport rejection is tested before any network request. Device Keystore behavior still needs a physical QA handset test.
- Unsigned manual validation only: fresh build, existing 14 JVM suites, new transport deny suite, DEX and four ABI checks. No signing, installation, hosted data or production change.

## Stage 47 — actual Android audio routing
- Kotlin implements NativeAudioRoute, retaining the Java-facing API, confirmed earpiece gating for proximity, foreground active-call restrictions, modern device routing, honest legacy selection and cleanup.
- Controller additionally migrates bounded JPEG photo compression; Market migrates local fixed-code call diagnostics. Existing WebRTC call state machine and XML remain unchanged; native AI remains disabled.
- Fresh unsigned SDK35 APK, JVM tests including direct Kotlin route classification, original nonprivate JVM descriptor comparison, DEX, microphone/network permissions, four ABIs and zip alignment pass. Physical microphone, speaker/earpiece, proximity and image capture still require handset QA. No signing, installation or production change.

## Stage 50 — native Controller view controls and login
- NativeDesign, NativeViews and LoginScreen are Kotlin implementations with unchanged XML semantic colors, password masks, verified owner shop selection, Market connect, restore and browser recovery actions.
- Original Java-facing nonprivate field and method descriptors match. Full unsigned SDK35 build, existing JVM suites, focused pure view helper interop, DEX, four ABI and alignment verification pass. UI behavior on a physical Android handset still requires QA.
- No signing, install, provider, hosted authentication, production or resource layout changes.

## Stage 53 — native Agent, Notifications and Restock screens
- Kotlin controls the actual native XML screen lifecycle, text, filters, selected date intervals, owner proposal confirmation, notification navigation, and bounded verified API read/write callbacks. Existing views, role boundaries and service endpoints remain unchanged.
- Complete unsigned SDK35 build, all existing JVM suites, exact nonprivate Java ABI comparison, DEX, four ABI, microphone/network permissions and alignment checks pass. No hardware UI, signed installation, real AI request or hosted data test has occurred.

## Stage 58 — native Home, Orders and Automation
- Kotlin owns the actual native Home dashboard/date range chart, Orders list and masked details/confirmed transitions, and original-shop Automation screen and guarded rule actions. Existing XML, data boundaries, owner authorization, request keys and sample-only behavior remain.
- Full unsigned SDK35 build, existing JVM suites, nonprivate JVM descriptors, DEX, four ABIs, permissions and alignment checks pass. Real handset UI, signed APK installation, actual transactions and hosted actions remain outside this QA build.

## Stage 61 — actual Kotlin Controller API
- Kotlin implements the complete Main/Market owner authentication, session refresh/recovery, verified shop and workspace pin, scoped read and mutation transport, call signaling/history, financial/staff/backup controls, idempotency, and explicit AI proposal approval. Existing endpoints and authorization rules remain intact.
- Full unsigned Android SDK35 build, JVM fixtures, exact original class descriptors/throws and transport allowlist, DEX, four ABI, microphone/network permissions and alignment passed. No real provider, hosted account/data, signing, device installation or deployment.

## Stage 63 — native Controller human calls
- Kotlin implements the actual foreground owner call session, offer/answer/ICE, microphone and remote audio, ringing/ringback, timeout, route selection, generation guards and deterministic teardown. Existing owner and selected-store scope and Android secure-window handling remain.
- Full unsigned SDK35 build and existing JVM suite passed; original call class and nested callback ABI matched, DEX/4 ABIs/microphone/network permissions and alignment verified. Physical handset audio and signing/installation remain untested.

## Stage 65 — Kotlin catalog spreadsheet codec
- Actual bounded XLSX/UTF-8 CSV reading, Unicode export, strict row schema, relationship allowlist and archive/XML safety moved to Kotlin. No formulas, macros, links, traversal or external entities are accepted.
- Existing catalog preview and stale revision tests, all native JVM tests and unsigned SDK35 build passed. Original public/package JVM descriptors, DEX, permissions, four ABIs and alignment verified. No live catalog changes.

## Stage 67 — Kotlin encrypted recovery
- Actual allowlisted snapshot validation, scope and relational checks, PBKDF2-SHA256/AES-256-GCM authenticated encryption, bounded Base64 and buffer clearing migrated to Kotlin. Same recovery format and no restore endpoint.
- Existing authenticated recovery/wrong pass/tamper/tenant/schema tests, all JVM tests, full unsigned SDK35 build, original ABI, DEX, four ABI, permission and alignment checks pass. Synthetic data only; no hosted backup/restore.

## Stage 68 — native coupon and finance screen runtime
- Actual Kotlin coupon listing/editor/toggle and private owner finance date, filter, cost, expense and void forms preserve server validation, explicit confirmation, request keys and existing XML.
- All native JVM tests, unsigned SDK35 build, original screen ABI, DEX, four ABI, microphone/network permissions and alignment passed. No hosted accounting, physical device or signed APK test.

## Stage 70 — native staff and encrypted backup UI
- Actual Kotlin staff read-only permission review/revoke and audit UI, secure passphrase dialogs, scoped encrypted file selection/export and local verification. Existing confirmation, scope and zeroing behavior retained; no server restore.
- All JVM tests, unsigned SDK35 build, original screen/callback ABI, DEX, four ABIs, media permissions and alignment pass. No hosted staff, data or device action.

## Stage 72

Actual Kotlin bounded SAF import/export, verified snapshot, preview, selection cap and idempotent atomic update. JVM, previous BulkScreen ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No hosted imports or writes.

## Stage 74 — native product list/editor

Actual Kotlin catalog search, existing photo picker, editor/variant validation and confirmed revision-bound mutation. Native JVM suite, original screen ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No live catalog changes.

## Stage 76

Actual Kotlin settings, revision-confirmed profile and website updates, owner-scoped reports and channel status. Native JVM, original ABI, unsigned SDK35, DEX, media permissions, four ABIs and alignment pass. No hosted configuration changes.

## Stage 78

Actual Kotlin thread cache, search, guarded send and read watermark, call metadata and directional bubble rendering. Native JVM, original ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. No actual customer chat.

## Stage 80 — full handwritten Controller native Kotlin

Actual Activity lifecycle, navigation, explicit discard and sign-out, serial requests, vault and recovery, snapshot/approval guards, permission and SAF callbacks. All 42 handwritten production Android source files are now Kotlin; XML stays XML and generated R / JVM Java test fixtures remain intentional. Full JVM, previous Activity and callback ABI, unsigned SDK35, DEX, four ABIs, media permissions and alignment passed. Physical handset verification remains pending.
