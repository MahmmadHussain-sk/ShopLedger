# ShopLedger

## Project overview

ShopLedger is a Node.js/Express point-of-sale app for retail and wholesale orders, inventory, customer Khata credit, GST calculations, and printable invoices. The browser UI is under `public/`; API endpoints are in `routes/`; domain logic is in `lib/`; persistent application data is `data/db.json`.

## Commands

- `npm start` starts the Express server.
- `npm test` runs the Node built-in test runner (`node --test`).

There is no separate build or lint command currently defined in `package.json`.

Set `ADMIN_KEY` to enable the admin export endpoint. Shop invoice details can be configured with `SHOP_NAME`, `SHOP_TAGLINE`, `SHOP_ADDRESS`, `SHOP_PHONE`, `SHOP_GSTIN`, and `SHOP_STATE_CODE`. Keep these values and any `.env` files out of version control.

## Important domain rules

- `routes/orders.js` is the order-creation entry point. It resolves product snapshots, checks stock, calculates totals, charges Khata when selected, deducts inventory, creates the order, appends an audit entry, and writes the database.
- Use `lib/pricing.js` as the canonical checkout total calculator. `lib/invoice.js` calls `pricing.computeTotals()` so invoice and checkout totals stay aligned.
- GST slabs and the fallback rate are configured in `config.js` and resolved by `lib/tax.js`. Coupons are configured in `config.js` and validated/calculated in `lib/coupons.js`.
- Products use `stock` and `reserved`; sellable stock is physical stock minus reserved stock. Order line items use `id` and `qty`. `inventory.reserve()` deducts from physical stock; `inventory.release()` returns cancelled order quantities to physical stock.
- Persist order dates as `DD/MM/YYYY` strings using `lib/dates.js`. Use `normalizeDateKey()` for accepted date input and `dateSortKey()` for chronological comparisons.
- Settlement amounts arrive from JSON request bodies and must be converted to finite numbers before arithmetic. Ledger balance is opening balance plus billed minus settled.
- `lib/store.js` persists the application state in a single JSON file. Avoid editing `data/db.json` unless the task explicitly requires a data change; preserve existing records.

## Change and test guidance

- Keep changes focused and follow the existing CommonJS, callback-based, and ES5-style JavaScript patterns.
- Add focused tests in `test/` for new or corrected business behavior, and run `npm test` when available.
- Do not add dependencies or introduce a new persistence format unless the task requires it.
- Treat customer data and the admin export configuration as sensitive; do not copy credentials or personal data into documentation, logs, or examples.
