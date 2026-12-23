# SalesSathi backend

First backend milestone: PostgreSQL schema and stock/order smoke tests. No credentials,
HTTP API, deployment, real customer data, or channel integrations are included.

Run against a fresh PostgreSQL test database:
~~~sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/001_initial.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/orders.sql
~~~

Amounts use integer paisa and order items snapshot the unit price. Confirmation
and cancellation adjust stock atomically. Only confirmed paid orders count in
sales totals; recording payment never charges or refunds a customer.

Next: implement authenticated HTTP endpoints with a restricted database role and
derive the active shop from the authenticated user. Do not expose the database
directly to Android or enable direct public access to this schema.
