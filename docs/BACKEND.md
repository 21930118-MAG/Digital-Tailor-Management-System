# The Good Fit backend

The web app uses Express 5 and MySQL 8.4 through `mysql2/promise`. Express serves both the React build and `/api` on one origin. The portable HTML always uses its own fictional records. It never connects to MySQL.

## First setup on a new computer

Install Node.js 22.12 or newer and MySQL 8.4. Start MySQL and use a database administrator in MySQL Workbench or the MySQL client to create the project databases and an application account. Replace the password placeholder with a unique random password first. The test database is optional unless you run the integration or browser tests.

```sql
CREATE DATABASE good_fit CHARACTER SET utf8mb4;
CREATE DATABASE good_fit_test CHARACTER SET utf8mb4;
CREATE USER 'good_fit_app'@'127.0.0.1' IDENTIFIED BY 'replace-with-a-random-password';
GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES, INDEX
  ON good_fit.* TO 'good_fit_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES, INDEX, DELETE
  ON good_fit_test.* TO 'good_fit_app'@'127.0.0.1';
SELECT @@datadir, @@port, @@ssl_ca;
```

In PowerShell, from the project folder, run the following once. Keep an existing `.env` if you already have one.

```powershell
npm ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
node -e "for (const key of ['SESSION_SECRET','TRACKING_SECRET']) console.log(key+'='+require('node:crypto').randomBytes(40).toString('hex'))"
```

Edit `.env` locally.

- Set `DB_PASSWORD` to the application account password and `DB_PORT` to the port reported by MySQL.
- For the standard local MySQL installation, set `DB_SSL_CA` to the full path of the server's public CA file. The last SQL query gives the data directory and CA filename. Use forward slashes on Windows, for example `DB_SSL_CA="C:/ProgramData/MySQL/MySQL Server 8.4/Data/ca.pem"`. Use a readable copy of the public CA if needed. Keep private keys inside the database directory. The client verifies this CA. A loopback connection to `127.0.0.1` accepts MySQL's auto-generated certificate without a DNS name.
- Fill the two secret fields with the independent values generated above. Keep them stable between starts. Do not put passwords or secrets in any `VITE_` variable. Those variables are visible to the browser.
- Keep `VITE_USE_MOCK_API=false` and `VITE_API_BASE_URL=/api`. Set `VITE_DEMO_ACCOUNTS=true` only for a local database with the fictional accounts if you want the shortcut buttons.
- `PORT` defaults to 3000. With the default proxy, leave `APP_ORIGIN` unset. If separately hosting a trusted frontend, configure its exact origin including scheme and port, without a trailing slash. The local setup uses same-origin cookies.

## Create tables and try the app

```powershell
npm run db:setup
npm run db:seed
npm run build
npm start
```

Open [The Good Fit](http://127.0.0.1:3000/login). For the fictional data, sign in with `customer@thegoodfit.demo`, `sulaiman.hawwa@thegoodfit.demo` or `mahmoud.ag@thegoodfit.demo` and password `Tailor123!`. Try a different browser profile for each role. Submit a customer request, approve it in the senior profile, then open the assigned job as the helper. Refresh the customer's order to see the saved changes.

`db:setup` applies [schema.sql](../server/db/schema.sql) to an existing database. It creates missing tables and adds missing profile columns while retaining the existing data. `db:seed` loads fixtures only into empty tables in a development database. It creates all four fictional accounts, hashes their passwords and issues private links. The seeded credentials are public. Use only fictional data in this environment.

### Updating a database created before My Account

Fresh databases already contain the new columns. For a previous installation, run `npm run db:setup` with a database user allowed to alter `user_accounts`. If the app account has limited privileges, the administrator can instead run the following once in Workbench on each old schema, including `good_fit_test` if used. Check for existing columns before adding them.

```sql
USE good_fit;
SHOW COLUMNS FROM user_accounts;
ALTER TABLE user_accounts
  ADD COLUMN staff_phone VARCHAR(40) NOT NULL DEFAULT '',
  ADD COLUMN avatar MEDIUMBLOB;
```

Customer phone numbers remain on the linked contact. Staff phone numbers use `staff_phone`. Optional profile photos are stored as small JPEG thumbnails. Account IDs and order relationships stay unchanged. Rebuild React and restart Express after updating.

For later runs, start MySQL and use `npm start`. Rebuild after frontend or `VITE_` setting changes. Express binds to `127.0.0.1`. A local tracking URL works on the computer running Express. Sharing across computers requires a hosted API and web app.

For a database seeded before the LIU catalog update, run `npm run db:refresh-demo` once. This updates the two original staff logins and adds Indigo Denim, Emerald Jersey and Cocoa Fleece with opening stock. Existing customer records, orders, passwords and stock history are retained. Fresh installations already include these changes.

## Development and verification

Run `npm run dev:api` in one terminal and `npm run dev` in another. Open the URL Vite prints. It forwards `/api` to Express. Stop `npm start` first if it is already using the API port. For browser-only development, `npm run dev:mock` works without a database.

```powershell
npm test
npm run test:api
npm run build
npx playwright install chromium
npm run verify:api
npm run build:demo
npm run verify:demo
```

Run the two database checks one at a time. They require an empty, separate `DB_TEST_NAME` ending in `_test`. The harness takes a database lock, creates the schema, seeds fictional records, starts Express on a temporary port and removes the test records afterward. It refuses to use the configured app database or a populated set of tables. The browser check uses the compiled web app in `dist/`. Both database checks leave the normal development records alone.

## Model and behavior

[The API contract](API-CONTRACT.md) maps the twelve tables to React. Each order has an internal numeric key and a unique public reference such as `AT-1008`. The API uses string IDs. Money and fabric lengths use fixed-point decimal columns. The server records timestamps in UTC and validates appointments and calendar dates in Beirut local time.

- `server/accounts.js` separates contacts from logins. Server-side scrypt hashes protect passwords. A signed HttpOnly cookie carries a session identifier, version and eight-hour expiry. Every protected request reloads the active account and role. Logout or changing an account's access invalidates its existing sessions.
- `server/orders/` handles order reads, approval, measurements, visits, production, payments and handover. The API checks role and order ownership. Guest tracking returns a limited projection. Only the token hash is stored alongside the random link ID. A separate server secret reproduces the copyable token for authorized users. Links expire after 365 days and the senior can revoke them earlier.
- `server/inventory.js` computes balances from the ledger. Transactions lock affected orders and fabric rows before validating balances. Per-account request keys protect against repeated orders, payments and manual movements. Competing sales cannot reserve the same metres twice.
- Card and bank transfers are ledger entries only. This project has no external payment processor or messaging service. The development setup runs locally. Internet deployment needs HTTPS, private staff credentials, a separately managed database and operational backups. The production cookie requires HTTPS through a trusted local reverse proxy.

Keep `.env`, MySQL files and local tools out of Git. Share the [portable presentation](../presentation/Digital-Tailor-Demo.html) for a demonstration without a server.
