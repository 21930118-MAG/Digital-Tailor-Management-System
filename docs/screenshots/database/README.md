# The Good Fit · MySQL tables

Each screenshot shows the SQL query and its results from a freshly seeded MySQL test database. The browser displays selected columns and every sample row. Password hashes, profile pictures and tracking tokens are excluded.

## Follow order AT-1001

1. Find order `1001` in [orders](05-orders.png). It belongs to customer `c1` and is assigned to account `a2`.
2. Find `line1` in [order_fabric_lines](09-order_fabric_lines.png). The order uses 3 metres of fabric `f2`, Midnight Wool.
3. Look up `line1` in [stock_movements](10-stock_movements.png). The reservation adds 3 metres to reserved stock and leaves physical stock unchanged.
4. Check [payments](11-payments.png). Receipt `RCPT-001` records $60 against the $180 total, leaving $120 due.

## Screenshots

| Area | Tables |
| --- | --- |
| People | [customers](01-customers.png) · [user_accounts](02-user_accounts.png) |
| Catalogue | [designs](03-designs.png) · [fabrics](04-fabrics.png) |
| Production | [orders](05-orders.png) · [measurements](06-measurements.png) · [fittings](07-fittings.png) · [order_events](08-order_events.png) |
| Inventory | [order_fabric_lines](09-order_fabric_lines.png) · [stock_movements](10-stock_movements.png) |
| Receipts and tracking | [payments](11-payments.png) · [tracking_links](12-tracking_links.png) |

## Regenerate

Follow the [database setup guide](../../BACKEND.md) and configure `DB_TEST_NAME` to use an empty, separate database ending in `_test`. From the project root, run these commands with MySQL running.

```powershell
npx playwright install chromium
npm run docs:database
```

The script loads the sample records, checks the displayed values against MySQL, saves the PNGs and clears the test records. It leaves the application database untouched. Dates reflect the capture time.
