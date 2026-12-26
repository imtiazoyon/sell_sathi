> Historical pilot documentation. For the active Native v1 application, see docs/android/native-v1.md.

# Android architecture and feature map

## Data and module boundaries

```text
MainActivity / ControllerEntryScreen
  ├─ LiveControllerActivity → fixed HTTPS Controller website
  │     └─ website-managed Main + verified Market admin sessions
  ├─ CloudActivity → legacy native online UI → repositories → RpcClient → AuthSession
  │     └─ Main Supabase API only
  └─ offline DemoRoute UI → DemoStore → local demo preferences
```

These modes are independent. Do not pass native auth tokens to the WebView or use native legacy data as a substitute for Market data. Do not move Market data into Main or local preferences. Product/stock/checkout/chat changes on the live website belong in the separate Controller and E-commerce repositories; Android is not a second copy of that frontend.

All Java paths below are relative to `app/src/main/java/com/salessathi/frontend/`. XML paths are relative to `app/src/main/res/layout/`.

## Launcher and current live Controller

| Responsibility | Java source | XML / tests |
| --- | --- | --- |
| Activity entry, local mode state, tab mapping | `MainActivity.java` | `activity_main.xml` |
| Three-mode landing screen | `controller/ControllerEntryScreen.java` | `screen_controller_entry.xml` |
| Fixed-origin HTTPS navigation, allowed external link and spreadsheet download policy | `controller/ControllerNavigation.java` | `tests/android/ControllerNavigationTest.java` |
| Live WebView lifecycle, session clear, user-initiated safe browser fallback and bounded file export | `controller/LiveControllerActivity.java` | `activity_live_controller.xml` |

The default live mode opens the [hosted Controller](https://sell-sathi.imtiazahmedoyon.workers.dev/). The owner logs into Controller and connects the independent verified Market administrator through its existing flows. It uses the same responsive UI as web, so Products, orders, Inbox, Owner AI, Settings, notifications, finance and backup improvements are web features rather than duplicate native screens.

### Security invariants

- The WebView is restricted to the fixed HTTPS Controller host and default HTTPS port. External HTTPS navigation requires a user click and confirmation, then uses the system browser; no account token or cookie is forwarded. External redirects, non-HTTPS and arbitrary intent/file/content/javascript navigation are blocked.
- TLS errors are cancelled, app JS interfaces are absent, mixed-content/file URL/universal file access and third-party cookies are disabled. Trusted-site JavaScript and DOM storage are enabled; WebView debugging/autofill are disabled. Native code does not read auth tokens.
- Email verification/recovery links use the system browser. Return to the app and use the normal verified login. Browser and app sessions stay separate.
- Website Settings Logout revokes remote session. Native Close clears embedded local session/browsing state. Rotation preserves active page; a process restart requires fresh login.
- The Browser button opens the same Controller in a regular browser with its independent session. Encrypted `.ssbackup` and unsupported MIME downloads use that fallback; same-origin spreadsheet export is a bounded, ZIP/MIME-checked download with explicit Create Document action. No general-purpose blob handler or JS bridge. File input/export callbacks still need device tests.
- Microphone/camera WebView permissions are denied intentionally. AI voice and social-channel integration are separate. Network errors show an error, not the old catalog.
- Publishable configuration keys are public, not service-role credentials. Keep real secrets out of repository and Android frontend.

## Legacy native online (Main API only)

| Layer | Responsibility |
| --- | --- |
| `online/ui/CloudActivity.java` | Lifecycle, one I/O queue, refresh and active route |
| `online/ui/CloudRoute.java`, `CloudScreen.java` | Named nav destinations and shared form/widget helpers |
| `online/ui/Cloud*Screen.java` | Login, shop, Home, Agent, Products, Orders, Channels, Messenger read-only screens; matching `screen_cloud_*.xml` |
| `online/data/CloudServices.java` | Composes one in-memory session, authenticated RPC client and repositories |
| `online/data/AuthSession.java`, `RpcClient.java`, `CloudConfig.java` | Auth lifecycle, RPC envelope, public client configuration |
| `online/data/CloudTransport.java`, `SupabaseTransport.java`, `Json.java` | Stateless HTTPS transport and JSON helpers |
| `online/data/ShopRepository.java`, `ProductRepository.java`, `OrderRepository.java`, `AgentRepository.java`, `MessengerRepository.java` | Own Main API RPC names, payloads and data operations; no independent sessions |
| `online/data/ProductPhotoRepository.java`, `online/media/CloudPhoto.java` | Private Main photo HTTP reads/uploads and Android JPEG compression |
| `online/domain/OnlineInputs.java`, `BanglaMoney.java`, `OrderRequestKey.java`, `AgentInterpreter.java` | Input validation, integer paisa money formatting, idempotency key lifecycle, rule-based review-only Agent |
| `backend/` | Historical Main SQL/API fixtures; authoritative migrations are maintained in the active web/backend branch |

UI → domain rules or repository → RPC client → auth session → stateless transport. Do not introduce new independent sessions in repositories. Staff membership and shop permissions must remain server-enforced. The legacy native Agent is **not** the live hosted LLM; old Channels Messenger is receive-only for a mapped page. No native outbound reply or social-channel credential persistence.

## Offline demo

| Feature | Java source | XML |
| --- | --- | --- |
| Named routes | `ui/DemoRoute.java` | Stable saved integer values 0–5, tested; Channels selects Settings tab |
| Older login preview | `ui/LoginScreen.java` | `screen_login.xml` |
| Dashboard and paid sample sales | `ui/HomeScreen.java` | `screen_home.xml` |
| Channel tabs and contacts | `ui/InboxScreen.java` | `screen_inbox.xml` |
| Conversation and local replies | `ui/ChatScreen.java` | `screen_chat.xml` |
| Catalog and inventory | `ui/ProductsScreen.java` | `screen_products.xml` |
| Order, consent, stock, recorded sample payment | `ui/OrdersScreen.java` | `screen_orders.xml` |
| Shop settings and connection preview | `ui/SettingsScreen.java`, `ChannelsScreen.java` | `screen_settings.xml`, `screen_channels.xml` |
| Demo completion | `ui/DemoChecklistScreen.java` | `dialog_demo_checklist.xml` |
| Shared widgets / state | `ui/Screen.java`, `data/DemoStore.java` | `res/values/frontend_styles.xml`, `res/drawable/front_*.xml` |

Static sections and navigation use XML. Data-driven rows/dialogs are rendered from arrays at runtime. Keep the existing preference names/keys; the demo must not launch automatically or be mistaken for a connected store. When adding a destination, add a named route and test its stable Bundle value and tab association.

## Where the active web/backend source lives

- [SalesSathi Controller active web branch](https://github.com/imtiazoyon/sell_sathi/tree/salessathi-web): deployed Controller and current Main integration/Worker.
- [SalesSathi E-commerce main](https://github.com/imtiazoyon/Sell_sathi_E-commerce-/tree/main): separate Market datastore, storefront, auth and business functions.
- This branch's `web/` and `backend/` remain as historical support fixtures. See their respective READMEs; do not apply their migrations or deploy their archived assets to current production.
