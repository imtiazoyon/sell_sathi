# SalesSathi web demo

This is a static browser-local demo. Serve this folder over HTTP (for instance, from the repository root run `python -m http.server 8000 --directory web` and open `http://localhost:8000`). No dependencies or build command are required. For static hosting, publish the `web` directory.

Use Demo mode to add sample products, confirm or cancel orders, record payment,
and try the simulated inbox. State is saved to localStorage in the current browser.
No real credentials, customer data, payments, chat, Android sync, or Supabase
connection are included. Do not enter real customer information in the demo.

For the next milestone, use an authenticated shared API and the PostgreSQL
schema in `backend/`. Do not include database credentials in this frontend.
