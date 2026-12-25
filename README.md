# SalesSathiFrontend — developer handoff

Android 8+, Java + Android XML. App ID: com.salessathi.frontend. This Android branch includes the original offline demo and a separate native online pilot using the main SalesSathi authenticated API. No real social-channel message transmission is enabled. See [ANDROID_ONLINE.md](ANDROID_ONLINE.md) for the online feature package map, tests and integration boundaries.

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

