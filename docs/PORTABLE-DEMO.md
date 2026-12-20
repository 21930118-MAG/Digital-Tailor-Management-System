# Portable Offline Presentation

## Generate The File

On the development computer, from the project folder:

```powershell
npm install
npm run build:demo
```

This creates **`presentation/Digital-Tailor-Demo.html`**. It contains the React application, routes, mock services, seed data, styles, catalog photographs, browser icon, and fonts. The regular `npm run build` output in `dist/` is separate.

## Send And Open

Copy `Digital-Tailor-Demo.html` to the presentation computer, for example on a USB drive or through a file attachment. Also send `docs/Digital-Tailor-Frontend-Walkthrough.pdf` if you want the presentation slides. The HTML needs no adjacent asset folders, Node.js installation, package installation, server, or internet connection on that computer.

Save the HTML locally and **double-click it** to open it in a modern browser. Chrome or Edge are suitable Chromium browsers. Verification uses Chromium with internet access disabled. Open the saved file in a browser, rather than an email client's attachment preview.

The address will resemble:

```text
file:///C:/Presentation/Digital-Tailor-Demo.html#/login
```

Use the labelled demo buttons on Sign In, or use `customer@thegoodfit.demo`, `sulaiman.hawwa@thegoodfit.demo`, or `mahmoud.ag@thegoodfit.demo`. Each password is `Tailor123!`.

## Presentation Behaviour

- All public pages, customer pages, helper workflows, and senior management pages are included.
- My Account is available from customer initials or the mobile menu and from the staff sidebar. The demo keeps profile edits and photos in its own browser storage. Use fictional passwords. Enter changed credentials manually because the shortcuts use the original logins.
- The banner shows whether this browser saves changes for this file. A temporary demo loses changes when you close or refresh the tab. Moving an earlier demo from the project root to the presentation folder can start a separate set of records.
- The portable build always uses mock services, even when the web app uses Express and MySQL. Reset Demo Data changes this demo alone. No server or internet request is required.
- Hash routes keep navigation inside the same HTML file. The normal web build continues to use browser-history routes.
- Order tracking links use the actual file's path plus `#/track/<token>`. Copy Tracking Link provides a clickable Open Private Tracking link as well, including when the clipboard API is unavailable. The tracking form accepts either the full local URL or the code.
- Browser storage is used when allowed. If access is blocked or the storage quota is exceeded, the application continues with in-memory records for that open page. Login, switching demo roles, orders, tracking, and stock changes work in this mode.
- In-memory records are lost when the page is refreshed or closed. Browser storage rules for local HTML files vary by browser and file location. Keep the file in one location and one browser tab during the presentation.
- The HTML contains the starting seed data, not an export of your current browser's transactions. Another computer starts with its own demo data. A tracking link refers to records in that local demo; it does not transmit an order to another computer.
- Senior users can open Reports and choose Reset Demo Data. After confirmation, the seed records and stock are restored, the bag is cleared, and the app returns to demo login. This also works without persistent storage.

## How The Build Works

| File | Responsibility |
| --- | --- |
| `vite.config.js` | Enables `vite-plugin-singlefile` and hash-mode configuration only for `--mode demo` |
| `scripts/build-demo.mjs` | Builds in memory, checks that one HTML asset remains, embeds font notices, and saves the presentation file |
| `build/studioAssetsPlugin.js` | Embeds local catalog image bytes and the favicon for the portable build |
| `src/components/ui/StudioImage.jsx` | Resolves readable catalog paths to embedded images in portable mode |
| `src/app/App.jsx` | Selects HashRouter for the demo and BrowserRouter for the web app |
| `src/utils/storage.js` | Shared browser storage adapter with an in-memory fallback |
| `src/utils/trackingLinks.js` | Builds file-compatible tracking links and reads pasted codes or links |
| `src/utils/demoEnvironment.js` | Shared portable-build flag |

The fonts are self-hosted Fontsource packages. Their font files are inlined in the portable CSS. Full font license notices are included as an HTML comment in the generated file. Image paths and descriptions in `seedData.js` remain easy to edit. Adding a `.jpg` photograph to `public/images/` includes it in the next portable build.

## Verify The Actual File

```powershell
npx playwright install chromium
npm run build:demo
npm run verify:demo
```

The verification opens the generated HTML through `file://`, sets the browser context offline before loading it, and repeats the workflows with localStorage deliberately blocked. It also tests a byte-identical copy in a separate folder with spaces in its name and no supporting asset files.

Checks include all three demo roles, customer order creation and fractional fabric checkout, helper shop intake, senior approval, tracking links, fabric reservations, cutting, cancellation release, fractional stock deliveries, route guards, navigation, Reset Demo Data, images, fonts, and network requests. With storage available, it checks that refresh preserves saved changes. Reports and actual screenshots are written to `docs/portable-demo/`.

If Chromium is installed in a custom location, set `PLAYWRIGHT_BROWSERS_PATH` before running the verifier. This is a development-only test dependency; it is not needed on the presentation computer.
