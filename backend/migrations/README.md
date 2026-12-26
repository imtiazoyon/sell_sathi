# Historical Main SQL migration index

Keep the filenames and order stable. These are earlier Main API schema snapshots, not Market migrations. They are retained for legacy native test fixtures; do not apply them to a populated project or assume they are the latest production schema.

| File | Responsibility |
| --- | --- |
| `001_initial.sql` | Base shop, product, stock and order tables/functions |
| `001b_private_schema.sql` | Move Main internals to private schema / access boundary |
| `002_authenticated_pilot_api.sql` | Authenticated Main shop membership and restricted public RPCs |
| `003_product_photos.sql` | Private product photo storage policies/path handling |
| `004_business_agent.sql` | Legacy Main rule-based Agent functions |
| `005_business_agent_cron.sql` | Historical internal Agent scheduler setup |
| `006_messenger_inbox_pilot.sql` | Main receive-only Messenger pilot / scoped thread history |

Run only the fixture's declared subset in its disposable test environment. In particular the historical cross-client fixture omits the cron migration and creates synthetic auth/storage scaffolding; it does not imply a deployable production database. See the active Controller branch for current migration guidance, and the independent Market repository for Market schema, customer chat and order features.
