# Application Verification

## Express And MySQL

The backend was tested using MySQL Community Server 8.4.11 and the twelve-table InnoDB schema. [The backend guide](BACKEND.md) describes setup and how to repeat the checks.

- `npm run test:api` runs eight scenarios against a separate, empty MySQL database. They cover registration, profile updates, password changes, session invalidation, customer search, role and ownership rules, contact creation, approval, reassignment, scheduling, measurement history, payments, refunds, collection, tracking expiry and revocation, stock, design changes and staff access.
- The transaction checks submit competing fabric reservations and competing payments. Exactly one succeeds when the two together exceed availability or balance. A failed multi-line counter order leaves the contact count and fabric ledger unchanged.
- `npm run verify:api` runs the built React application through Express in Chromium. Four separate sessions demonstrate a customer request, senior approval, helper progress and guest tracking. SQL reads confirm the selected customer, order and fractional delivery. All roles open My Account. A photo and phone number persist after refresh, the photo can be removed and a helper can change their password. Reports exclude the demo reset action.

## Frontend Demo

Verification was performed against the actual Vite production bundle served locally, using Chromium through Playwright. Browser verification creates its own isolated browser context and fictional transactions. No existing user account or real service is used.

## Passed Checks

- `npm run build`: production bundle created successfully.
- `npm test` covers 33 focused cases including account changes, permissions, financial entries, stock, earlier data formats, storage errors and local tracking URLs.
- `npm run verify:browser` runs 27 checks in Chromium and saves 49 screenshots. The verification report includes any uncaught browser errors.
- `node scripts/check-appearance.mjs` checks 84 page and viewport combinations at 320, 390, 768, 1024, 1280 and 1440 px. It also checks 450 field focus states. Tables use 16 px text and scroll inside their containers.
- Desktop viewport: 1440 × 960. Mobile viewport: 390 × 844.

## Portable Offline Build

`npm run build:demo` produces `presentation/Digital-Tailor-Demo.html`. `npm run verify:demo` tested that actual artifact through a `file://` URL with the browser offline before it loaded. A second run tested a byte-identical copy in a folder with spaces, with access to localStorage blocked.

Both runs passed 16 checks each, for 32 offline checks. These include the storage notice, login and role switching, account phone updates, customer search, measurement copying and clearing, customer requests, fractional fabric checkout, helper intake, senior approval, file-compatible tracking links, stock movements, fractional deliveries, page navigation, mobile staff navigation and Reset Demo Data. The persistent run also checked refresh persistence. All three font families and catalog images loaded from embedded data, with zero HTTP requests, zero supporting local-file requests and no uncaught JavaScript errors.

`docs/portable-demo/verification.json` records the artifact's SHA-256 hash, file size, tested file URLs, resource checks, and individual results. Screenshots from both modes are saved beside it. Generation and presentation instructions are in `docs/PORTABLE-DEMO.md`.

The exact successful browser run time, local URL, check names, and screenshot count are stored in `browser-verification.json`. Screenshot page names, roles, routes, and main actions are stored in `screenshots/manifest.json`.

## Browser Journeys

1. Customer purchased 2.5 metres of fabric, received an order reference, and reserved the expected stock.
2. Customer submitted a design-prefilled tailoring request, found it in My Orders, and retained the record after refresh.
3. A customer opening another customer's order by direct URL received an access-denied message.
4. Helper created a new shop contact without an account and saved an intake Draft.
5. Helper entering the senior inventory route directly was redirected to Access Denied.
6. Senior approved the helper intake and manually entered its price, date, and assigned tailor.
7. Helper saved In Progress, and the actual private tracking link showed the saved update.
8. A fitting that required adjustments proceeded through more work, a later approved fitting, and senior final readiness.
9. Senior recorded payment, settled the balance, confirmed Collected, and opened the printable confirmation.
10. Fabric cutting reduced physical stock and released the reservation exactly once.
11. Cancellation released an unused fabric reservation.
12. Mobile public navigation opened and followed a route.
13. Mobile staff navigation and a horizontally scrollable table remained usable without overflowing the document.
14. No uncaught JavaScript page errors occurred throughout the journeys.
15. The Good Fit branding and enlarged default typography appear in the browser.
16. Invalid or excessive fabric quantities prevented checkout until corrected.
17. The report rejected a reversed date range, showed an empty period and recalculated net receipts and outstanding balances for one service, source and stage.
18. Copying measurements into a new order preserved the original measurements.
19. An immediate counter handover took full payment for 1.25 m and consumed the stock once.
20. A mailed repair required a reason for a hold, returned to Awaiting Garment on resume and required physical arrival before approval.
21. A fitting no-show left the order ready for another appointment.
22. An archived fabric disappeared from the public catalog while remaining on its previous sale.
23. A newly published design appeared in the catalog and disappeared when archived.
24. Creating a staff account and disabling a helper flagged open assignments. Reactivation cleared the warning.
25. An agreement revision preserved the earlier date and reason. Revoking an actual link hid the order summary.
26. A registration error preserved entered data. The corrected account could navigate back and forward through an unknown-order screen.
27. Customers and staff opened My Account from their own navigation.

The script also captures public services, catalogs, checkout, login, registration, customer pages, staff management screens, invalid/expired/revoked tracking, access denial, and not-found states. It exercises catalog filters and customer measurement entry. Screenshots represent real saved application states.

## Focused Domain Tests

The Node test suite checks reservation and consumption calculations, no duplicate stock reduction at collection, cancellation after or before consumption, all-or-nothing rollback on stock failure, direct helper service-action restrictions, customer ownership, contact-only intake, senior manual approval, mailed garment arrival, measurement revision isolation, fitting approval, date revision reasons, duplicate payment keys, refund validation, settlement before handover, the final senior guard, tracking redaction, fractional transaction price snapshots, and opening stock for new fabrics.

## Issues Found And Resolved

- Search fields drew separate focus outlines around the text and the outer box. The shared field styles now draw one purple ring along the visible border, including the search icon. The responsive script checks focus on inputs, selects and textareas at all six widths.
- Fitting forms reused field IDs. Shared fields now use React's unique IDs so each visible label addresses its own input.
- Sign-out could retain a protected-page return route. Navigation now leaves the protected route before the account is cleared.
- A visually hidden table heading could escape its scroll container on mobile. The table wrapper now establishes the positioning context and contains its own horizontal scrolling.

## Limits Of Verification

The checks cover core journeys and domain constraints in a local development environment. Cross-browser coverage, a formal accessibility audit, external payment processing, messaging and mailing are outside these checks.

The PDF generator reopens the finished PDF, checks text and page count, and renders representative pages for visual inspection. The route coverage index maps implemented routes to presentation pages.
