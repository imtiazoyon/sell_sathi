# Native Android v1

All screen layouts are editable in Android Studio's layout designer. Shared cards
and repeated list rows are constructed using native LinearLayout, Button and
TextView; no web content is loaded inside the activity.

| Screen | XML | Java |
|---|---|---|
| Login | native_screen_login.xml | LoginScreen |
| Owner shop | native_screen_shops.xml | LoginScreen |
| Market connect | native_screen_connect.xml | LoginScreen |
| Home | native_screen_home.xml | HomeScreen |
| Products | native_screen_products.xml | ProductsScreen |
| Product editor | native_screen_product_edit.xml | ProductsScreen |
| SKU variant | native_screen_variant.xml | ProductsScreen |
| Orders | native_screen_orders.xml | OrdersScreen |
| Inbox | native_screen_inbox.xml | InboxScreen |
| Chat | native_screen_chat.xml | InboxScreen |
| Owner Agent | native_screen_agent.xml | AgentScreen |
| Settings | native_screen_settings.xml | SettingsScreen |
| Website settings | native_screen_site.xml | SettingsScreen |
| AI Instructions | native_screen_instructions.xml | SettingsScreen |
| Reports | native_screen_report.xml | SettingsScreen |

The activity owns route state, a serial background executor, session persistence,
and foreground-only chat refresh. Child screens receive no credentials.
Each request uses the appropriate project token. Writes verify owner context,
Market role and existing server-side business constraints. AI changes require
explicit confirmation, unchanged revision or guarded order snapshot and an
idempotency key. Passwords never go into local preferences; tokens are encrypted
via Android Keystore. A network failure does not intentionally log out a valid
session. Back from Home backgrounds the app; logout is explicit.

## Acceptance checks (device + authorized test data)
1. Install the separate QA APK alongside previous builds; no old app update.
2. Login with existing verified Controller owner, then the independent verified
   Market admin with matching email. A staff or buyer account must be denied.
3. Compare active products, stock and order state against the Controller web.
4. Create one authorized sample product, change its price/stock, edit SKU variant
   and select a photo; verify web sync. Check stale edits reject after web changes.
5. Open website conversation, send a sample Human reply, verify attribution and
   AI priority. Leave the app and return; the backend timer should still operate.
6. Ask Owner Agent a question, request a change using sample data, decline and
   verify no mutation; approve a separate sample proposal and confirm web state.
7. Back through screen history; background/restore; explicit sign-out clears local
   sessions. Test a network interruption and portrait/landscape.
8. Verify no actual money is collected or shipment dispatched.

The SDK validation APK is signed with a local QA key and separate package name.
It is not the existing production app identity/signing lineage. Do not distribute
as a store release without conventional Gradle build, device tests and proper signing.
