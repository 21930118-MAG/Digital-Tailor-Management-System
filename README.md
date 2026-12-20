# The Good Fit | Digital Tailor Management

The Good Fit is a React, Node.js, Express and MySQL application for a fictional tailoring shop at LIU, Al Khyara - West Bekaa. Customers, helpers and senior tailors share the same orders and inventory through the API. A separate [portable HTML demo](presentation/Digital-Tailor-Demo.html) runs offline with its own fictional records.

## Install And Run

**For a presentation**, download the HTML file and double-click it. You only need a browser.

**For the full application**, follow the [MySQL and environment setup guide](docs/BACKEND.md). Use Node.js 22.12 or newer, npm and MySQL 8.4. After creating the databases, installing packages and filling in `.env`, run the following once for a development database.

```powershell
npm run db:setup
npm run db:seed
npm run build
npm start
```

Open [The Good Fit](http://127.0.0.1:3000). For later runs, start MySQL and run `npm start`. To develop with live reload, run `npm run dev:api` and `npm run dev` in separate terminals. Vite forwards `/api` to Express.

The [database walkthrough](output/pdf/Digital-Tailor-Database-Walkthrough.pdf) introduces all 12 MySQL tables. You can also [browse the individual screenshots](docs/screenshots/database/README.md).

**To explore the React source without MySQL**, run the following commands and open the local URL printed by Vite.

```powershell
npm ci
npm run dev:mock
```

Express, Vite development and Vite preview support direct route refreshes. A separate static host needs an application fallback to `index.html` and an API proxy.

## Portable Offline Demo

Download [the offline demo](presentation/Digital-Tailor-Demo.html) using GitHub's **Download raw file** button, or extract it from the project ZIP. Double-click the saved HTML. It includes the application, images, fonts, and fictional records. The presentation computer needs only a browser. The [walkthrough](docs/Digital-Tailor-Frontend-Walkthrough.pdf) covers all three roles.

Run `npm run build:demo` to regenerate `presentation/Digital-Tailor-Demo.html` from source. The build uses hash routing. Moving the file can start a new browser storage context. Use one location for a presentation and regenerate tracking links if the path changes.

All roles and mock workflows are included. Tracking links use the local HTML file. Browser storage is used when available; otherwise records last for the open page in memory. Reset Demo Data is available to the senior under Reports and returns to demo login after confirmation.

See `docs/PORTABLE-DEMO.md` for generation, opening, storage behaviour, and `npm run verify:demo` instructions. The source folders and walkthrough PDF remain alongside the portable file.

## Demo Accounts

These accounts are available offline and in a development database populated by `npm run db:seed`. Every password is **`Tailor123!`**. Use the demo buttons on `/login` when shown, or enter the credentials normally. Keep the fictional accounts on a local machine.

| Role | Email | What To Try |
| --- | --- | --- |
| Customer | `customer@thegoodfit.demo` | Request tailoring, buy 2.5 m of fabric, view only Leila's orders |
| Sulaiman Hawwa (Helper Tailor) | `sulaiman.hawwa@thegoodfit.demo` | Create an intake for a new contact, record measurements and assigned progress |
| Mahmoud A.G. (Senior Tailor / Admin) | `mahmoud.ag@thegoodfit.demo` | Approve intakes, set dates, record payments, manage stock and staff |

The seeded Maya customer account is `maya@thegoodfit.demo` with the same password, useful for ownership checks. The logins and customer records are for demonstration only.

### My Account

Customers can open their initials in the header or choose My Account from the mobile menu. Both staff roles have My Account in the sidebar. Edit the name, phone, sign-in email and optional photo, then select Save Profile. Changing the email or password requires the current password. Use the new credentials in the regular sign-in form afterward. Demo shortcuts use the starter credentials.

Use only fictional credentials and photos in the offline demo. Browser demo accounts stay in local storage or temporary memory. They are separate from MySQL accounts.

In the mock demo, try `/track/private-at-1001-7f9c`, `/track/expired-demo` or `/track/revoked-demo`. MySQL orders receive unique private links. Copy a link from the order details page. Senior staff can revoke links.

## Suggested Demonstration

1. Sign in as the customer. Choose a design, submit a request, and open it from My Orders. Its price and expected date remain pending.
2. Add 2.5 metres of Natural Linen to the cart and confirm checkout. Fabric is reserved, with payment and collection at the studio.
3. Sign in as the helper. In New Shop Order, search for an existing customer by name, phone or email. Choose a result to reuse measurements, or use New Contact to record a walk-in repair without creating a login. A helper saves an intake Draft.
4. Sign in as the senior, open that draft, manually enter an agreed price and date, assign Sulaiman Hawwa, and approve it.
5. Sign in as the helper, open the assigned job, and move it to In Progress. Copy the tracking link and open it to see the same saved status.
6. On `AT-1003`, review the first fitting's requested adjustments. Move back to In Progress, then Ready For Fitting. Record approval for the scheduled second visit. The senior can then mark Ready For Collection.
7. For a simple repair, the senior can move directly from In Progress to Ready For Collection. Record the outstanding payment under Payments, then mark Collected. Open View Confirmation to print the receipt summary.
8. On `AT-1001`, record the fabric cut. Midnight Wool decreases physically by 3 m and its 3 m reservation is released in the same transaction. Collection cannot deduct it again.
9. Cancel an unused fabric reservation and see its release in the inventory ledger. Consumed cloth and all payment history are retained.
10. In Reports, review calculated totals. In the browser demo, a senior can use Reset Demo Data to restore the original dataset. The database app has no reset route.

## Routes And Page Files

| Routes | Page File |
| --- | --- |
| `/` | `src/pages/public/Home.jsx` |
| `/services` | `src/pages/public/Services.jsx` |
| `/designs`, `/fabrics` | `src/pages/public/Catalog.jsx` |
| `/cart`, `/checkout` | `src/pages/public/CartPages.jsx` |
| `/login`, `/register` | `src/pages/public/AuthPages.jsx` |
| `/account`, `/staff/account` | `src/pages/MyAccount.jsx` |
| `/track`, `/track/:token` | `src/pages/public/Tracking.jsx` |
| `/request-order`, `/staff/orders/new` | `src/pages/customer/RequestOrder.jsx` |
| `/my-orders`, `/staff/orders` | `src/pages/customer/MyOrders.jsx` |
| `/my-orders/:orderId`, `/staff/orders/:orderId` | `src/pages/customer/OrderDetails.jsx` |
| `/staff` | `src/pages/staff/Dashboard.jsx` |
| `/staff/customers`, `/staff/customers/:customerId` | `src/pages/staff/Customers.jsx` |
| `/staff/fittings` | `src/pages/staff/Fittings.jsx` |
| `/staff/designs` | `src/pages/staff/DesignManagement.jsx` |
| `/staff/inventory`, `/staff/inventory/:fabricId` | `src/pages/staff/Inventory.jsx` |
| `/staff/reports` | `src/pages/staff/Reports.jsx` |
| `/staff/users` | `src/pages/staff/StaffManagement.jsx` |
| `/access-denied`, unknown routes | `src/pages/public/UtilityPages.jsx` |

## Shared File Map

| Location | Purpose |
| --- | --- |
| `src/app/App.jsx` | Small provider and router composition |
| `src/app/router.jsx` | Routes, role guards, and scroll restoration |
| `src/components/layout/Layout.jsx` | Public header/footer, staff sidebar, mobile navigation |
| `src/components/ui/Common.jsx` | Labelled fields, action forms, confirmation dialogs, loading/error/empty states |
| `src/components/orders/OrderTable.jsx` | Reusable scrollable order table |
| `src/contexts/AuthContext.jsx` | Active account and login/logout |
| `src/contexts/CartContext.jsx` | Persistent fractional fabric cart |
| `src/services/apiClient.js` | Mock/HTTP configuration and shared asynchronous client |
| `src/services/*Service.js` | Named domain entry points used by pages |
| `src/services/mockActions.js` | Validated mock domain operations and authorization checks |
| `src/mocks/seedData.js` | Fictional related customers, accounts, orders, designs, payments, and stock |
| `src/mocks/mockStore.js` | localStorage persistence and atomic clone/validate/commit transactions |
| `src/mocks/storageMigration.js` | One-time migration that preserves existing demo orders, accounts, session, and cart after the rebrand |
| `src/utils/storage.js` | Browser storage with a session-only memory fallback |
| `src/utils/trackingLinks.js` | Web and local HTML tracking URLs |
| `src/components/ui/StudioImage.jsx` | Catalog images for web and embedded portable mode |
| `build/studioAssetsPlugin.js`, `scripts/build-demo.mjs` | Single-file offline build without modifying the source layout |
| `scripts/verify-demo.mjs` | Offline file:// checks in persistent and blocked-storage modes |
| `docs/PORTABLE-DEMO.md`, `docs/portable-demo/` | Portable instructions, verification report, and screenshots |
| `src/utils/orderRules.js` | Status values, allowed transitions, helper targets, next actions |
| `src/utils/permissions.js` | Role and order ownership checks |
| `src/utils/inventoryCalculations.js` | Physical, reserved, and available metre calculations |
| `src/utils/formatters.js`, `validators.js` | Money, dates, rounding, and shared input validation |
| `src/styles/tokens.css` | Brand palette and typefaces |
| `src/styles/globals.css` | Universal controls, panels, tables, forms, and dialogs |
| `src/styles/components.css` | Public and staff layouts, page styles, responsive and print rules |
| `public/images/` | Local replacement-friendly photographs |
| `tests/domain.test.js` | Focused permissions, workflow, payment, and ledger regression checks |
| `scripts/verify-browser.mjs` | Actual Playwright journeys and screenshot capture |
| `scripts/check-appearance.mjs` | Typography and horizontal overflow checks across six browser widths |
| `scripts/create_walkthrough.py` | Rebuild the landscape PDF from the screenshot manifest |
| `server/app.js`, `server/index.js` | Express routes, session handling, request validation and web startup |
| `server/db/` | MySQL schema, connection pool, transactions and development data |
| `server/orders/` | Order intake, visibility, production, fittings, payments and tracking |
| `server/accounts.js`, `server/inventory.js` | Contacts, staff, catalog and stock ledger |
| `tests/integration/`, `scripts/verify-api.mjs` | Isolated MySQL and full-stack browser tests |
| `docs/BACKEND.md`, `docs/API-CONTRACT.md` | Database setup, verification and Express request and response shapes |
| `docs/browser-verification.json` | Results of the latest successful browser verification |
| `docs/responsive-verification.json` | Computed text sizes and page widths from responsive verification |
| `docs/screenshots/manifest.json` | Page, role, route, and action for every captured screenshot |
| `docs/Digital-Tailor-Frontend-Walkthrough.pdf` | Presentation and route coverage index |

## Business Rules And Assumptions

- One shop, USD currency, centimetres, and metres with at most two decimals. MySQL stores amounts and quantities as `DECIMAL` values.
- Customer contacts are separate from login accounts. Deactivation preserves account IDs and all order references.
- Helpers can read assigned jobs and their own unassigned intake drafts or mailed intakes. A change of assignee ends the original helper's access. Customers see their own orders. A walk-in needs a name and at least one contact method. Select an existing customer to copy measurements into a new tailoring request.
- New service requests have no price or expected date. Only a senior approval or reasoned agreement revision writes an expected completion date. The application never estimates one from workload. Seeded relative dates are illustrative fictional historical agreements.
- Helpers save ordinary intakes as Draft. Mailed repairs start at Awaiting Garment for every role. Staff must record Garment Received before senior approval. Approval sets Queued, price, date and assignment together. Senior holds and cancellations require reasons. Resume returns to the previous stage.
- Custom tailoring needs an approved fitting before senior final readiness. A simple repair may go directly from In Progress to Ready For Collection. Adjustments can return to production and another fitting.
- Fabric checkout reserves stock for collection. At the counter a senior can also select **Record Full Payment And Hand Over Now**. The sale, payment, stock movement and collection time are then saved together. Fabric sales have no production stages or completion dates.
- On service approval, fabric requirements reserve stock. Cutting consumes stock and releases the corresponding reservation. Collection consumes only reservations not previously consumed. Cancelling releases unused reservations and retains consumed cloth.
- Cancellation does not erase financial history. A senior can record a refund separately. Collection requires the balance to be zero.
- Payment forms disable repeated clicks and services require unique transaction keys. Invalid or duplicate submissions do not commit partial records.
- Fitting collision checks apply to the assigned tailor and scheduled visits at the same date/time. There is no calendar provider or duration-based availability engine.
- Measurement revisions are order-specific snapshots. A new revision never edits earlier snapshots or other orders.
- Stock adjustments record movement type, signed physical change, actor, timestamp, and reason. Opening Stock is allowed once per fabric. Deliveries add stock; consumption subtracts it; corrections can be positive or negative. Reservations are adjusted only through order actions.
- Add A Fabric in the inventory page creates a catalog entry with zero stock. Open that entry to record its Opening Stock, then deliveries and later movements.
- Reports filter by service, source, stage and inclusive dates. Order counts and open balances use intake dates. Receipts use payment dates, including payments for older orders. Stock alerts always use current published fabrics. Collected and cancelled orders retain their payment records and are excluded from open balances.
- A fitting no-show keeps the job ready for a new appointment. Archiving a fabric removes it from new sales but retains existing orders and reservations. Deactivating staff flags open assignments for the senior.
- No workload scoring or automated completion-date prediction is implemented because neither is needed for these workflows.

## Storage And Limitations

The web build uses `/api` by default. Express authorizes each request against MySQL. It stores password hashes, uses signed HttpOnly session cookies, and checks status and balances inside transactions. Order, payment and inventory writes use locks and unique request keys. The shopping bag stays in the browser.

The portable build, `npm run dev:mock` and `VITE_USE_MOCK_API=true` use mock services. Accounts and orders stay in browser storage with an in-memory fallback. Use only fictional information and one demo tab at a time. Demo data and MySQL records are independent.

Images are illustrative rather than exact product swatches. Replace files in `public/images/` or edit the paths and descriptions in `seedData.js`, then reset demo data and rebuild. Image sources are recorded in `docs/ASSET-CREDITS.md`. Fonts are self-hosted, and the portable build embeds their files. No email, shipment label, actual checkout charge, or public deployment is performed.

## Verification And Screenshot Reproduction

```powershell
npm test
npm run build
npx playwright install chromium
```

Use `npm run test:api` and `npm run verify:api` for database-backed checks after [configuring the test database](docs/BACKEND.md). For the frontend screenshot scripts, run `npm run dev:mock -- --host 127.0.0.1` in one terminal. In another, use its URL.

```powershell
$env:APP_URL='http://127.0.0.1:5173'
npm run verify:browser
node scripts/check-appearance.mjs
npm run build:demo
npm run verify:demo
```

The script uses an isolated browser context, exercises real forms and links, checks persisted records, and writes actual desktop (1440 × 960) and mobile (390 × 844) screenshots. Its reset affects only that isolated test context. If Chromium is installed in a custom location, set `PLAYWRIGHT_BROWSERS_PATH` accordingly.

To regenerate the PDF:

```powershell
python -m pip install reportlab pymupdf
python scripts/create_walkthrough.py
```

The PDF script also accepts dependencies installed under `.tools/python`. Verification evidence is in `docs/VERIFICATION.md` and the browser JSON report. No screenshots are synthetic interface mockups.

Run `python scripts/create_database_walkthrough.py` on Windows with ReportLab, Segoe UI and Georgia to rebuild the database PDF from the saved screenshots. To update the sample records first, follow the [screenshot instructions](docs/screenshots/database/README.md) and check the examples in the PDF script against the new results.

The walkthrough includes a portable-demo page. Run `npm run build:demo` and `npm run verify:demo` to refresh its offline screenshots and evidence before regenerating the PDF.

## The Good Fit Brand And Readability Update

The interface uses the new wordmark, browser icon, page metadata, demo email domain, receipts, and presentation branding. Main text and controls use roughly 16-18 px, while supporting metadata uses 12-14 px. Headings are larger throughout. The public navigation switches to a drawer on tablets, and staff navigation and order details have room for the larger text.

Existing browser records are copied once into the new `the-good-fit-*` storage keys. Orders, payment and measurement history, contact links, the active account, and the fabric bag are preserved. Existing demo account email addresses migrate to `@thegoodfit.demo`. Passwords remain `Tailor123!`.

The [current walkthrough](docs/Digital-Tailor-Frontend-Walkthrough.pdf) is included in the project. Older editions remain available in Git history.
