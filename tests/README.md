# Test index — Android branch

| Area | Files / entrypoint |
| --- | --- |
| Pure JVM offline demo routes | `android/DemoRouteTest.java`, `android/demo-navigation.sh` |
| Pure JVM Controller origin/navigation/download policy | `android/ControllerNavigationTest.java`, `android/controller-navigation.sh` |
| Legacy native Main repositories and domain | `android/CloudStructureTest.java`, `android/run.sh` (JVM `org.json:json:20240303` jar) |
| Unsigned Android SDK package check | `android/validate-apk.sh` |
| Historical Java + Main browser fixture | `android/CrossClientFixture.java`, `android/cross-client.mjs` (matching archived UI, not current Controller) |
| Legacy browser Agent standalone and isolated DB | `business-agent-unit.cjs`, `business-agent-db-local.mjs` |
| Legacy product photo unit/DB/browser | `product-photos-unit.cjs`, `product-photos-db-local.mjs`, `product-photos-browser.cjs` |
| Historical Main SQL checks | `../backend/tests/orders.sql`, `../backend/tests/authenticated_pilot.sql` (disposable matching database only) |

Use `bash scripts/check-android.sh help` for the consolidated native check command. [Development guide](../docs/android/development.md) explains prerequisites and the device QA checklist. Current Controller and Market browser tests live in their active respective repositories.
