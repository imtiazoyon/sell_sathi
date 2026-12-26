# Controller business management: stock and restock analysis

Settings → Stock ও Restock বিশ্লেষণ, after owner connects the corresponding Market administrator.

- This view uses the existing verified owner/account-bound full Market snapshot. No additional API, database table, migration, credentials, payment, data synchronization or automatic stock/purchase action.
- Active, non-deleted Market SKUs only. Product quantity is exact, as captured in order items; current stock comes from the current Market product row. No personal data appears.
- Select 7, 30 or 90 complete days in Asia/Dhaka, excluding today. Today’s partial figures, the preceding equal-sized period, daily series and per-product metrics are displayed separately.
- Dated paid unit sales: confirmed orders currently paid; version 1 must be Delivered, with exactly one supported payment event, no refund status. Legacy paid orders are dated only by an unambiguous exact order-specific payment action in available recent audit. Unknown or future/ambiguous dates are explicitly excluded and counted; return, cancelled, unpaid, pending and unresolved fulfillment/refunds excluded. Historical returns may change historical displayed net units.
- Review flags: stock ≤5 and observed sales during complete range/today, or stock below a seven-day repeat-of-observed-pace scenario (only after sales evidence on ≥3 distinct full days, with no unknown date units for that product). Low stock without sale evidence is a manual-demand-check flag. Sparse data otherwise reports unknown, not "do not restock." No quantitative purchase recommendation, future demand forecast or automated purchasing.
- Inventory availability history, stockouts, sales channel beyond Market, historical completeness, lead time, days since product launch, true demand and seasonality are not known. The snapshot's orders array is complete for the present account_snapshot implementation (SQL has no limit); historical legacy audit itself is limited to 40 latest actions. No historical availability is invented. Order count in snapshot is shown. The analysis is an observational tool for sample recorded sales, not proof of real money/fulfillment.

Tests: 
`node tests/controller-restock.mjs`
`MARKET_SOURCE=/path/to/Market node tests/controller-restock-browser.mjs`

Browser uses two isolated PGlite databases, local intercepted fixture auth and synthetic sample checkout lifecycle. No real API calls. Tests verify owner connect, staff/direct route restriction, isolated workspace exclusion, privacy, 320/390/1280 layouts, filters/ranges/details and unchanged snapshot.
