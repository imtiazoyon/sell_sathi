# SalesSathi — Developer entry point

This default branch is the **original offline Android preview**. It is retained for history; do not use it as the source of truth for the currently hosted application.

## Start with the active project

| Work to maintain | Repository / branch | Entry point |
| --- | --- | --- |
| SalesSathi Controller (web, AI Worker, channel and owner tools) | [sell_sathi / salessathi-web](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-web) | [Developer README](https://github.com/imtiazoyon/sell_sathi/blob/salessathi-web/README.md) |
| SalesSathi Android (live Controller entry and legacy/native screens) | [sell_sathi / salessathi-android-online](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-android-online) | [Android developer README](https://github.com/imtiazoyon/sell_sathi/blob/salessathi-android-online/README.md) |
| SalesSathi Market storefront and independent commerce database | [Sell_sathi_E-commerce- / main](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/tree/main) | [Market developer README](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/blob/main/README.md) |
| Original offline Android prototype | `salessathi-initial` (this branch) | Historical notes below |
| Meta pilot history | `salessathi-meta-pilot` | Reference only; active integration is maintained on the Controller branch |

The Controller operates the Market without merging or copying its database. Keep deployment targets, credentials and migrations scoped to the correct project. Do not deploy this historical branch, commit passwords/API secrets or test against real customer records. The active branch readmes explain local development, tests, and troubleshooting.

---

# SalesSathiFrontend — developer handoff

Android 8+, Java + Android XML. App ID: com.salessathi.frontend. This is an offline preview: no backend credentials, permissions or real message transmission. The previous SalesSathi demo is a separate project/package.

| Area | Java in `app/src/main/java/com/salessathi/frontend/` | XML in `app/src/main/res/layout/` |
| --- | --- | --- |
| App shell and navigation | MainActivity.java | activity_main.xml |
| Demo login | ui/LoginScreen.java | screen_login.xml |
| Dashboard and paid sales | ui/HomeScreen.java | screen_home.xml |
| Channel tabs and contacts | ui/InboxScreen.java | screen_inbox.xml |
| Conversation and local replies | ui/ChatScreen.java | screen_chat.xml |
| Catalog and inventory | ui/ProductsScreen.java | screen_products.xml |
| Order, consent, stock, and recorded payments | ui/OrdersScreen.java | screen_orders.xml |
| Settings and shop | ui/SettingsScreen.java | screen_settings.xml |
| Meta channel setup preview | ui/ChannelsScreen.java | screen_channels.xml |
| Demo completion | ui/DemoChecklistScreen.java | dialog_demo_checklist.xml |

Common view and form helpers are in `ui/Screen.java`. Static sections and navigation use XML; variable-length rows and dialogs are created from data at runtime. Shared colors and layout style attributes are in `res/values/frontend_styles.xml` and `res/drawable/front_*.xml`. The app-level theme is in `res/values/styles.xml`. `data/DemoStore.java` owns locally persisted model data and keeps the same preference names and keys as the prior build.

## Build and test
Open the root (the folder with settings.gradle) in Android Studio. Use SDK Platform 35, Gradle 8.9, and Gradle JDK 17 or 21. If needed, set Android Studio to use the project's installed local Gradle 8.9/JDK 21 to build offline. Run `assembleDebug`, then install `app/build/outputs/apk/debug/app-debug.apk` on an Android 8+ device. This is not a Play Store release.

Smoke test on test data: enter Demo; name the shop; edit a product; open a chat in each channel; confirm a draft order and verify stock; record payment and verify dashboard sales; check that channel setup remains disconnected and the demo checklist can be completed.

