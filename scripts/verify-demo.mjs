import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, "presentation", "Digital-Tailor-Demo.html");
const html = await fs.readFile(source);
const relocatedDirectory = path.join(
  root,
  "tmp",
  "Portable Presentation With Spaces",
);
await fs.mkdir(relocatedDirectory, { recursive: true });
const relocated = path.join(relocatedDirectory, "Digital-Tailor-Demo.html");
await fs.copyFile(source, relocated);
assert.equal(
  createHash("sha256")
    .update(await fs.readFile(relocated))
    .digest("hex"),
  createHash("sha256").update(html).digest("hex"),
);
await fs.mkdir(path.join(root, "docs/portable-demo"), { recursive: true });
const browser = await chromium.launch({ headless: true });
const runs = [];

async function run(memoryOnly) {
  const name = memoryOnly ? "memory-fallback" : "browser-storage";
  const file = memoryOnly ? relocated : source;
  const fileUrl = pathToFileURL(file).href;
  const context = await browser.newContext({
    offline: true,
    serviceWorkers: "block",
    viewport: { width: 1440, height: 960 },
  });
  if (memoryOnly)
    await context.addInitScript(() =>
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new DOMException(
            "Storage disabled for verification",
            "SecurityError",
          );
        },
        configurable: true,
      }),
    );
  const page = await context.newPage();
  const errors = [],
    networkRequests = [],
    extraFileRequests = [],
    checks = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) networkRequests.push(request.url());
    if (request.url().startsWith("file:") && !request.isNavigationRequest())
      extraFileRequests.push(request.url());
  });
  const pass = (label) => {
    checks.push(label);
    console.log(`PASS [${name}] ${label}`);
  };
  async function ready() {
    await page.locator("main").waitFor();
    await page.waitForFunction(
      () =>
        !document.querySelector(".loading") &&
        ![...document.querySelectorAll("button")].some(
          (b) => b.disabled && b.textContent.includes("Saving"),
        ),
    );
  }
  async function go(route) {
    await page.evaluate((value) => {
      window.location.hash = value;
    }, route);
    await page.waitForURL((url) => url.hash === "#" + route);
    await ready();
  }
  async function login(role) {
    await go("/login");
    const label = {
      customer: "Customer",
      helper: "Helper Tailor",
      senior: "Senior Tailor / Admin",
    }[role];
    await page
      .getByRole("button", { name: "Enter As " + label, exact: true })
      .click();
    await page.waitForURL((url) =>
      role === "customer"
        ? url.hash.startsWith("#/my-orders")
        : url.hash.startsWith("#/staff"),
    );
    await ready();
  }
  async function logout() {
    await page.getByRole("button", { name: "Sign Out", exact: true }).click();
    await page.waitForURL((url) => url.hash === "#/login" || url.hash === "#/");
    await ready();
  }
  async function confirm(label) {
    await page.getByRole("button", { name: label, exact: true }).click();
    if (label === "Cancel Order")
      await page
        .getByLabel("Cancellation Reason")
        .fill("Customer no longer needs this fabric.");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Confirm", exact: true })
      .click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await ready();
  }
  async function stock(physical, reserved, available) {
    await go("/staff/inventory");
    const row = page
      .getByRole("row")
      .filter({ has: page.getByRole("link", { name: /Natural Linen/ }) });
    const values = await row.getByRole("cell").allTextContents();
    assert.equal(values[1], physical + " m");
    assert.equal(values[2], reserved + " m");
    assert.equal(values[3], available + " m");
  }
  try {
    await page.goto(fileUrl, { waitUntil: "load" });
    await ready();
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    assert.equal(new URL(page.url()).protocol, "file:");
    assert.match(
      await page.locator(".storage-status").innerText(),
      memoryOnly ? /lost when you close or refresh/ : /saved in this browser/,
    );
    pass("The displayed persistence notice matches the available storage mode");
    await page.evaluate(() => document.fonts.ready);
    const resources = await page.evaluate(() => ({
      loadedFonts: [...document.fonts]
        .filter((font) => font.status === "loaded")
        .map((font) => font.family.replaceAll('"', "").replaceAll("'", "")),
      images: [...document.images].map((img) => ({
        embedded: img.src.startsWith("data:"),
        loaded: img.complete && img.naturalWidth > 0,
      })),
      scripts: document.querySelectorAll("script[src]").length,
      styles: document.querySelectorAll('link[rel="stylesheet"]').length,
      icon: document.querySelector('link[rel="icon"]').href.startsWith("data:"),
    }));
    for (const family of [
      "DM Sans Variable",
      "Manrope Variable",
      "Cormorant Garamond",
    ])
      assert.ok(
        resources.loadedFonts.includes(family),
        family + " must load from the HTML",
      );
    assert.ok(resources.images.every((img) => img.embedded && img.loaded));
    assert.equal(resources.scripts, 0);
    assert.equal(resources.styles, 0);
    assert.ok(resources.icon);
    await page.screenshot({
      path: path.join(root, "docs/portable-demo", name + "-home.png"),
    });
    pass(
      "Actual file:// HTML opens offline with embedded images, icon, scripts, CSS, and all three font families",
    );

    await login("customer");
    await go("/designs");
    await page
      .locator(".catalog-card")
      .first()
      .getByRole("link", { name: "Make It Yours" })
      .click();
    await ready();
    assert.match(page.url(), /#\/request-order\?design=d1$/);
    assert.equal(
      await page.getByLabel("Design Inspiration").inputValue(),
      "d1",
    );
    await page
      .getByLabel("Garment", { exact: true })
      .fill("Offline presentation blazer");
    await page
      .getByLabel("Your Instructions")
      .fill("Natural shoulders and a comfortable fit.");
    await page
      .getByRole("button", { name: "Submit Request", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Your Request Is With The Studio." })
      .waitFor();
    await page
      .getByRole("link", { name: "View Order Details", exact: true })
      .click();
    await ready();
    const requestId = new URL(page.url()).hash.split("/").pop();
    await go("/my-orders");
    await page.getByRole("link", { name: requestId, exact: true }).waitFor();
    pass(
      "Customer login, design-prefilled request, hash navigation, and saved My Orders work",
    );

    await page.getByRole("link", { name: "My Account", exact: true }).click();
    await page.getByLabel("Phone", { exact: true }).fill("76543218");
    await page.getByRole("button", { name: "Save Profile" }).click();
    await page.getByText("Changes saved successfully.").waitFor();
    await go("/my-orders");
    await go("/account");
    assert.equal(
      await page.getByLabel("Phone", { exact: true }).inputValue(),
      "76543218",
    );
    await page.getByLabel("Phone", { exact: true }).fill("+961 70 555 014");
    await page.getByRole("button", { name: "Save Profile" }).click();
    await page.getByText("Changes saved successfully.").waitFor();
    pass("My Account edits and restores the customer phone without a server");
    await go("/fabrics");
    await page
      .locator(".catalog-card")
      .first()
      .getByRole("button", { name: "Add To Cart" })
      .click();
    await go("/cart");
    assert.match(await page.locator(".cart-row").innerText(), /Natural Linen/);
    await page.getByRole("link", { name: "Continue To Checkout" }).click();
    await ready();
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Confirm Fabric Order" }).click();
    await page
      .getByRole("heading", { name: "Your Fabric Is Reserved." })
      .waitFor();
    const saleId = await page
      .locator(".confirmation strong")
      .first()
      .innerText();
    assert.match(await page.locator(".confirmation").innerText(), /\$60\.00/);
    pass("Customer orders 2.5 metres of fabric and receives a confirmation");

    await logout();
    await login("helper");
    await go("/staff/orders/new");
    await page.getByLabel("Search Customers").fill("70555014");
    await page.getByRole("button", { name: /Leila Haddad/ }).click();
    await page.getByLabel("Copy Measurements From").selectOption("AT-1001");
    assert.equal(await page.getByLabel("Chest (cm)").inputValue(), "92");
    await page.getByRole("button", { name: "Change Customer" }).click();
    assert.equal(await page.getByLabel("Chest (cm)").inputValue(), "");
    await page
      .getByRole("button", { name: "New Contact", exact: true })
      .click();
    await page.getByLabel("Customer Name").fill("Dalia Offline");
    await page.getByLabel("Email Address").fill("dalia-offline@example.com");
    await page.getByLabel("Phone", { exact: true }).fill("70000123");
    await page
      .getByLabel("Garment", { exact: true })
      .fill("Presentation jacket");
    await page
      .getByLabel("Your Instructions")
      .fill("A demonstration garment with three metres of linen.");
    await page.locator('select[name="fabricId"]').selectOption("f1");
    await page.getByLabel("Required Metres").fill("3");
    await page.getByRole("button", { name: "Save Intake Draft" }).click();
    await page
      .getByRole("heading", { name: "Your Intake Draft Is Saved." })
      .waitFor();
    await page.getByRole("link", { name: "View Order Details" }).click();
    await ready();
    const intakeId = new URL(page.url()).hash.split("/").pop();
    pass(
      "Helper searches by phone, copies and clears measurements, then saves a walk-in intake",
    );
    await page.evaluate(() => {
      window.location.hash = "/staff/inventory";
    });
    await page.waitForURL((url) => url.hash === "#/access-denied");
    await ready();
    pass(
      "Helper cannot open senior-only inventory through a direct hash route",
    );

    await logout();
    await login("senior");
    await go("/staff/orders/" + intakeId);
    await page.getByLabel("Agreed Price (USD)", { exact: true }).fill("140");
    await page
      .getByLabel("Expected Completion Date", { exact: true })
      .fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    await page.getByRole("button", { name: "Approve & Queue" }).click();
    await page.getByRole("heading", { name: "Queued", exact: true }).waitFor();
    await ready();
    const customerRoute = new URL(
      await page.locator(".detail-grid").getByRole("link").getAttribute("href"),
      page.url(),
    ).hash.slice(1);
    await stock(24, 8, 16);
    pass(
      "Senior switches roles, manually approves the intake, and reserves three metres",
    );

    await logout();
    await login("helper");
    await go("/staff/orders/" + intakeId);
    await page.getByLabel("Next Stage").selectOption("In Progress");
    await page.getByRole("button", { name: "Save Progress" }).click();
    await page
      .getByRole("heading", { name: "In Progress", exact: true })
      .waitFor();
    await ready();
    await confirm("Record Fabric Cut");
    await page.getByRole("button", { name: "Copy Tracking Link" }).click();
    const privateLink = await page
      .getByRole("link", { name: "Open Private Tracking", exact: true })
      .getAttribute("href");
    assert.ok(privateLink.startsWith(fileUrl + "#/track/"));
    assert.ok(!privateLink.includes("null/"));
    await page
      .getByRole("link", { name: "Open Private Tracking", exact: true })
      .click();
    await ready();
    await page.getByRole("heading", { name: intakeId, exact: true }).waitFor();
    assert.match(
      await page.locator(".tracking-result").innerText(),
      /In Progress/,
    );
    await go("/track");
    await page.getByLabel("Tracking Code Or Private Link").fill(privateLink);
    await page.getByRole("button", { name: "Track My Order" }).click();
    await ready();
    await page.getByRole("heading", { name: intakeId, exact: true }).waitFor();
    await page.screenshot({
      path: path.join(root, "docs/portable-demo", name + "-tracking.png"),
    });
    pass(
      "Generated file:// tracking link opens the saved helper update and can be pasted into tracking",
    );

    await logout();
    await login("senior");
    await stock(21, 5, 16);
    await go("/staff/orders/" + saleId);
    await confirm("Cancel Order");
    await stock(21, 2.5, 18.5);
    pass(
      "Fabric cutting changes physical stock once and cancellation releases unused reservation",
    );
    await go("/staff/inventory/f1");
    await page.getByLabel("Movement Type").selectOption("Delivery");
    await page.getByLabel("Physical Change (Metres)").fill("2.25");
    await page
      .getByLabel("Reason", { exact: true })
      .fill("Offline delivery demonstration");
    await page.getByRole("button", { name: "Record Movement" }).click();
    await page
      .getByRole("cell")
      .filter({ hasText: "Delivery: Offline delivery demonstration" })
      .waitFor();
    await stock(23.25, 2.5, 20.75);
    await page.screenshot({
      path: path.join(root, "docs/portable-demo", name + "-inventory.png"),
    });
    pass(
      "Senior records a fractional stock delivery through the offline ledger",
    );

    for (const route of [
      "/services",
      "/designs",
      "/fabrics",
      "/cart",
      "/checkout",
      "/request-order",
      "/register",
      "/staff",
      "/staff/orders",
      "/staff/orders/new",
      "/staff/orders/" + intakeId,
      "/staff/customers",
      customerRoute,
      "/staff/fittings",
      "/staff/designs",
      "/staff/inventory",
      "/staff/inventory/f1",
      "/staff/reports",
      "/staff/users",
    ]) {
      await go(route);
      assert.equal(
        await page
          .getByRole("heading", { name: "Page Not Found", exact: true })
          .count(),
        0,
      );
      const images = await page
        .locator("img")
        .evaluateAll((images) =>
          images.every(
            (img) =>
              img.src.startsWith("data:") &&
              img.complete &&
              img.naturalWidth > 0,
          ),
        );
      assert.ok(images, "Embedded images must display on " + route);
    }
    pass(
      "All public catalogs, account forms, staff pages, and management routes remain available",
    );

    if (!memoryOnly) {
      await go("/staff/inventory");
      await page.reload();
      await ready();
      await stock(23.25, 2.5, 20.75);
      pass(
        "Browser storage preserves login, created orders, and stock after file refresh",
      );
    } else
      pass(
        "Blocked localStorage supports the complete workflow in memory without reloading",
      );
    await go("/staff/reports");
    await confirm("Reset Demo Data");
    await page.waitForURL((url) => url.hash === "#/login");
    await login("senior");
    await stock(24, 2.5, 21.5);
    await go("/staff/orders");
    assert.equal(
      await page.getByRole("link", { name: intakeId, exact: true }).count(),
      0,
    );
    pass(
      "Confirmed Reset Demo Data restores seed orders and stock and returns to demo login",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await go("/staff");
    await page.getByRole("button", { name: "Open Navigation" }).click();
    await page.getByRole("link", { name: "Orders", exact: true }).click();
    await ready();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    pass("Offline mobile staff navigation and scrollable order tables work");
    assert.deepEqual(errors, []);
    assert.deepEqual(networkRequests, []);
    assert.deepEqual(extraFileRequests, []);
    pass(
      "No uncaught JavaScript errors, HTTP requests, or supporting local-file requests",
    );
    runs.push({
      mode: name,
      fileUrl,
      checks,
      resources,
      errors,
      networkRequests,
      extraFileRequests,
    });
  } catch (error) {
    await page.screenshot({
      path: path.join(root, "docs/portable-demo", name + "-failure.png"),
      fullPage: true,
    });
    throw error;
  } finally {
    await context.close();
  }
}
try {
  await run(false);
  await run(true);
  await fs.writeFile(
    path.join(root, "docs/portable-demo/verification.json"),
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        sourceFile: "presentation/Digital-Tailor-Demo.html",
        sha256: createHash("sha256").update(html).digest("hex"),
        bytes: html.length,
        internetDisabled: true,
        runs,
      },
      null,
      2,
    ),
  );
  console.log("Portable demo verified through file:// in both storage modes.");
} finally {
  await browser.close();
}
