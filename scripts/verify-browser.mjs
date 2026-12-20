import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
// Set PLAYWRIGHT_BROWSERS_PATH only if the host stores Chromium outside its usual location.
const base = process.env.APP_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: 1,
  locale: "en-GB",
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shots = [];
await fs.mkdir("docs/screenshots", { recursive: true });
async function go(route) {
  await page.goto(base + route, { waitUntil: "domcontentloaded" });
  await page.locator("main").waitFor({ state: "visible" });
  await page.locator(".loading").waitFor({ state: "hidden" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() =>
    Promise.all(
      [...document.images].map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            }),
      ),
    ),
  );
}
async function shot(file, title, role, route, action, options = {}) {
  // Mutations briefly reload their order. Capture the saved screen after that reload.
  await page.waitForFunction(
    () =>
      !document.querySelector(".loading") &&
      ![...document.querySelectorAll("button")].some(
        (button) => button.disabled && button.textContent.includes("Saving"),
      ),
  );
  const { preserveScroll = false, ...screenshotOptions } = options;
  if (!preserveScroll) await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "docs/screenshots/" + file + ".png",
    animations: "disabled",
    fullPage: false,
    ...screenshotOptions,
  });
  shots.push({ file: file + ".png", title, role, route, action });
}
async function login(role) {
  await go("/login");
  await page
    .getByRole("button", {
      name:
        "Enter As " +
        {
          customer: "Customer",
          helper: "Helper Tailor",
          senior: "Senior Tailor / Admin",
        }[role],
      exact: true,
    })
    .click();
  await page.waitForURL((url) =>
    role === "customer"
      ? url.pathname.startsWith("/my-orders")
      : url.pathname.startsWith("/staff"),
  );
  await go(role === "customer" ? "/my-orders" : "/staff");
  await page.locator(".loading").waitFor({ state: "hidden" });
}
async function logout() {
  await page.getByRole("button", { name: "Sign Out", exact: true }).click();
  await page.waitForURL(/\/(login)?$/);
}
const getStore = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem("the-good-fit-demo-v1")));
const waitStatus = (orderId, status) =>
  page.waitForFunction(
    ({ orderId, status }) =>
      JSON.parse(localStorage.getItem("the-good-fit-demo-v1")).orders.find(
        (o) => o.id === orderId,
      )?.status === status,
    { orderId, status },
  );
const checks = [];
const clickButton = (name) =>
  page.getByRole("button", { name, exact: true }).click();
const field = (name) =>
  page
    .getByLabel(name, { exact: true })
    .or(page.getByRole("combobox", { name, exact: true }));
async function confirmAction(name) {
  await clickButton(name);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
}
function passed(name) {
  checks.push(name);
  console.log("PASS " + name);
}
try {
  await go("/");
  await page.evaluate(() => {
    localStorage.clear();
  });
  await page.reload();
  assert.match(await page.title(), /The Good Fit/);
  assert.match(await page.locator("header .brand").innerText(), /The Good Fit/);
  assert.ok(
    await page
      .locator(".hero-copy > p")
      .evaluate(
        (element) => parseFloat(getComputedStyle(element).fontSize) >= 18,
      ),
  );
  passed("The Good Fit branding and larger default typography are present");
  await shot(
    "01-home",
    "Home",
    "Public",
    "/",
    "Discover the studio and choose a service.",
  );
  await go("/services");
  await shot(
    "02-services",
    "Our Services",
    "Public",
    "/services",
    "Choose custom tailoring, alterations, or fabrics.",
  );
  await go("/designs");
  await page.getByRole("button", { name: "Occasionwear", exact: true }).click();
  assert.equal(await page.locator(".catalog-card").count(), 1);
  await page.getByRole("button", { name: "All Designs", exact: true }).click();
  await shot(
    "03-designs",
    "Design Catalog",
    "Public",
    "/designs",
    "Search and filter designs, then prefill a request.",
  );
  await go("/fabrics");
  await shot(
    "04-fabrics",
    "Fabric Catalog",
    "Public",
    "/fabrics",
    "Choose a fractional metre quantity.",
  );
  await page
    .locator(".catalog-card")
    .first()
    .getByRole("button", { name: "Add To Cart" })
    .click();
  await page.getByRole("link", { name: "View Cart", exact: true }).click();
  const quantity = field("Natural Linen Metres");
  await quantity.fill("0");
  await page.getByText(/Metres must be positive/).waitFor();
  await quantity.fill("999");
  await page.getByText(/Reduce the quantity/).waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Continue To Checkout" }).count(),
    0,
  );
  await quantity.fill("2.5");
  await page.getByRole("link", { name: "Continue To Checkout" }).waitFor();
  await quantity.blur();
  passed(
    "Invalid cart quantities stay editable and block checkout until corrected",
  );
  await shot(
    "05-cart",
    "Fabric Cart",
    "Public",
    "/cart",
    "Review 2.5 metres and preserve the bag across navigation.",
  );
  await go("/checkout");
  await shot(
    "06-checkout-login",
    "Checkout Sign-In",
    "Public",
    "/checkout",
    "Sign in before confirming a fabric order.",
  );
  await go("/login");
  await shot(
    "07-login",
    "Login & Demo Access",
    "Public",
    "/login",
    "Enter clearly labelled customer, helper, or senior demos.",
    { fullPage: true },
  );
  await go("/register");
  await shot(
    "08-register",
    "Customer Registration",
    "Public",
    "/register",
    "Create a customer account linked to a contact record.",
  );
  await login("customer");
  await go("/checkout");
  await shot(
    "09-checkout",
    "Fabric Checkout",
    "Customer",
    "/checkout",
    "Confirm collection and payment at the shop.",
  );
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Confirm Fabric Order" }).click();
  await page
    .getByRole("heading", { name: "Your Fabric Is Reserved." })
    .waitFor();
  await shot(
    "10-fabric-confirmation",
    "Fabric Purchase Confirmation",
    "Customer",
    "/checkout",
    "The order reference confirms a 2.5 m reservation.",
  );
  let store = await getStore();
  const sale = store.orders.at(-1);
  assert.equal(sale.price, 60);
  assert.equal(sale.fabricLines[0].quantity, 2.5);
  passed("Customer purchases 2.5 metres and receives an order reference");
  await go("/request-order?design=d1");
  await page
    .getByLabel("Garment", { exact: true })
    .fill("Single-breasted studio blazer");
  await page.getByLabel("Chest (cm)").fill("94");
  await page
    .getByLabel("Your Instructions")
    .fill("A relaxed fit with natural shoulders and an inside pocket.");
  await shot(
    "11-tailoring-request",
    "Tailoring Request",
    "Customer",
    "/request-order",
    "A selected design prefills the form. Price and date stay pending.",
  );
  await page.getByRole("button", { name: "Submit Request" }).click();
  await page
    .getByRole("heading", { name: "Your Request Is With The Studio." })
    .waitFor();
  store = await getStore();
  const request = store.orders.at(-1);
  assert.equal(request.price, null);
  assert.equal(request.expectedDate, null);
  await go("/my-orders");
  await page.getByText(request.id, { exact: true }).waitFor();
  await shot(
    "12-my-orders",
    "My Orders",
    "Customer",
    "/my-orders",
    "Find the newly submitted request among your own orders.",
  );
  await page.reload();
  await page.getByText(request.id, { exact: true }).waitFor();
  passed(
    "Customer tailoring request appears in My Orders and persists after refresh",
  );
  await go("/my-orders/" + request.id);
  await shot(
    "13-customer-order",
    "Customer Order Details",
    "Customer",
    "/my-orders/:orderId",
    "Review progress and the next action.",
  );
  await go("/my-orders/AT-1003");
  await page.getByRole("alert").filter({ hasText: "Access denied" }).waitFor();
  await shot(
    "14-cross-customer-denied",
    "Order Ownership Protection",
    "Customer",
    "/my-orders/AT-1003",
    "A customer cannot open another customer’s order.",
  );
  passed("Cross-customer direct URL access is denied");
  await go("/request-order?type=repair");
  await page.getByLabel("Garment To Repair").fill("Wool coat");
  await page.getByLabel("Garment Intake").selectOption("Mail");
  await page
    .getByLabel("Requested Repair Work")
    .fill("Shorten both sleeves by 2 centimetres.");
  await shot(
    "15-repair-request",
    "Mailed Repair Request",
    "Customer",
    "/request-order?type=repair",
    "Choose optional mailed intake; garment arrival is required.",
  );
  await page.getByRole("link", { name: "My Account", exact: true }).click();
  await page.getByRole("heading", { name: "My Account" }).waitFor();
  await shot(
    "15a-customer-account",
    "Customer Account",
    "Customer",
    "/account",
    "Keep contact details current and manage the photo and password.",
  );
  await logout();
  await login("helper");
  await shot(
    "16-helper-dashboard",
    "Helper Dashboard",
    "Helper Tailor",
    "/staff",
    "View assigned work and authorized intakes.",
  );
  await page.getByRole("link", { name: "My Account", exact: true }).click();
  await page.getByRole("heading", { name: "My Account" }).waitFor();
  await shot(
    "16a-staff-account",
    "Staff Account",
    "Helper and senior tailors",
    "/staff/account",
    "Open My Account from the staff sidebar to update personal details.",
  );
  passed("Customers and staff can reach My Account from their own navigation");
  await go("/staff/orders/new");
  await page.getByRole("button", { name: "New Contact", exact: true }).click();
  await page.getByLabel("Customer Name").fill("Dalia Karim");
  await page.getByLabel("Email Address").fill("dalia@example.com");
  await page.getByLabel("Phone", { exact: true }).fill("+961 70 555 099");
  await page.getByLabel("Service Type").selectOption("Repair Or Alteration");
  await page.getByLabel("Garment To Repair").fill("Linen trousers");
  await page
    .getByLabel("Requested Repair Work")
    .fill("Shorten hem by 3 centimetres.");
  await shot(
    "17-helper-intake",
    "Shop Intake Without Login",
    "Helper Tailor",
    "/staff/orders/new",
    "Create a contact record and save a shop intake draft.",
  );
  await page.getByRole("button", { name: "Save Intake Draft" }).click();
  await page
    .getByRole("heading", { name: "Your Intake Draft Is Saved." })
    .waitFor();
  store = await getStore();
  const intake = store.orders.at(-1);
  assert.ok(!store.accounts.some((a) => a.customerId === intake.customerId));
  passed("Helper saves an intake for a contact without a login");
  await go("/staff/inventory");
  await page.waitForURL("**/access-denied");
  await shot(
    "18-helper-route-denied",
    "Senior Route Guard",
    "Helper Tailor",
    "/staff/inventory",
    "Direct inventory URLs are denied for helpers.",
  );
  passed("Helper direct senior-only route is denied");
  await logout();
  await login("senior");
  await shot(
    "19-senior-dashboard",
    "Senior Dashboard",
    "Senior Tailor / Admin",
    "/staff",
    "Review active orders, overdue jobs, upcoming fittings, and stock alerts.",
  );
  await go("/staff/orders");
  await shot(
    "20-staff-orders",
    "Staff Order List",
    "Senior Tailor / Admin",
    "/staff/orders",
    "Search and filter by service, source, status, tailor, and date.",
  );
  await go("/staff/orders/" + intake.id);
  const day = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Agreed Price (USD)", { exact: true }).fill("32");
  await page.getByLabel("Expected Completion Date", { exact: true }).fill(day);
  await page
    .getByRole("heading", { name: "Approve This Request" })
    .evaluate((el) => el.closest(".panel").scrollIntoView({ block: "end" }));
  await page.evaluate(() => window.scrollBy(0, 30));
  await shot(
    "21-senior-approval",
    "Senior Approval & Manual Date",
    "Senior Tailor / Admin",
    "/staff/orders/:orderId",
    "Manually agree a price, completion date, and assigned tailor.",
    { preserveScroll: true },
  );
  await page.getByRole("button", { name: "Approve & Queue" }).click();
  await waitStatus(intake.id, "Queued");
  passed("Senior approves helper intake with a manually entered expected date");
  await logout();
  await login("helper");
  await go("/staff/orders/" + intake.id);
  await page.getByLabel("Next Stage").selectOption("In Progress");
  await page.getByRole("button", { name: "Save Progress" }).click();
  await waitStatus(intake.id, "In Progress");
  await shot(
    "22-helper-progress",
    "Helper Work Update",
    "Helper Tailor",
    "/staff/orders/:orderId",
    "Save a permitted progress update without senior controls.",
  );
  await go("/track/" + intake.trackingToken);
  await page.getByRole("heading", { name: intake.id, exact: true }).waitFor();
  assert.ok(await page.getByText("In Progress", { exact: true }).count());
  await shot(
    "23-private-tracking",
    "Private Order Tracking",
    "Public",
    "/track/:token",
    "The saved work update appears in a limited public summary.",
  );
  passed("Helper progress update appears through a private tracking link");
  await go("/staff/orders/" + intake.id);
  await page.getByRole("tab", { name: "Measurements" }).click();
  await page.getByLabel("Waist (cm)").fill("78");
  await page.getByRole("button", { name: "Save Measurements" }).click();
  await page.getByText("Current Revision", { exact: true }).waitFor();
  await shot(
    "24-measurements",
    "Measurement Revisions",
    "Helper Tailor",
    "/staff/orders/:orderId",
    "Record order-specific measurements with revision history.",
  );
  await logout();
  await login("senior");
  await go("/staff/orders/AT-1003");
  await page.getByRole("tab", { name: "Fittings" }).click();
  await shot(
    "25-fitting-adjustments",
    "Fitting Feedback & Adjustments",
    "Senior Tailor / Admin",
    "/staff/orders/AT-1003",
    "Review adjustments from the first visit and the next scheduled fitting.",
  );
  await page.getByLabel("Next Stage").selectOption("In Progress");
  await page.getByRole("button", { name: "Save Progress" }).click();
  await waitStatus("AT-1003", "In Progress");
  await page.getByLabel("Next Stage").selectOption("Ready For Fitting");
  await page.getByRole("button", { name: "Save Progress" }).click();
  await waitStatus("AT-1003", "Ready For Fitting");
  await page.getByLabel("Customer Decision").selectOption("Approved");
  await page
    .getByLabel("Customer Feedback")
    .fill("Customer approves the adjusted waist and final fit.");
  await page.getByRole("button", { name: "Save Fitting Outcome" }).click();
  await page
    .locator(".fitting-record .badge")
    .filter({ hasText: "Approved" })
    .waitFor();
  await shot(
    "26-fitting-approved",
    "Final Fitting Approval",
    "Senior Tailor / Admin",
    "/staff/orders/AT-1003",
    "Record customer approval before senior final readiness.",
  );
  await page.getByLabel("Next Stage").selectOption("Ready For Collection");
  await page.getByRole("button", { name: "Save Progress" }).click();
  await waitStatus("AT-1003", "Ready For Collection");
  passed(
    "Fitting adjustments lead to a later approved fitting and final readiness",
  );
  await go("/staff/orders/" + intake.id);
  await page.getByLabel("Next Stage").selectOption("Ready For Collection");
  await page.getByRole("button", { name: "Save Progress" }).click();
  await waitStatus(intake.id, "Ready For Collection");
  await page.getByRole("tab", { name: "Payments" }).click();
  await page.getByLabel("Amount (USD)").fill("32");
  await page.getByLabel("Receipt Reference").fill("RCPT-DEMO-032");
  await page.getByRole("button", { name: "Record Transaction" }).click();
  await page.getByRole("cell").filter({ hasText: "RCPT-DEMO-032" }).waitFor();
  await shot(
    "27-payment",
    "Payment & Balance",
    "Senior Tailor / Admin",
    "/staff/orders/:orderId",
    "Record payment separately from garment progress.",
  );
  await page.getByLabel("Next Stage").selectOption("Collected");
  await page.getByRole("button", { name: "Save Progress" }).click();
  await waitStatus(intake.id, "Collected");
  await page.getByRole("button", { name: "View Confirmation" }).click();
  await shot(
    "28-collection-receipt",
    "Collection Confirmation",
    "Senior Tailor / Admin",
    "/staff/orders/:orderId",
    "Settle the balance, confirm handover, and view a printable confirmation.",
  );
  passed("Senior records payment and final collection");
  await go("/staff/orders/AT-1001");
  let before = (await getStore()).movements
    .filter((m) => m.fabricId === "f2")
    .reduce((s, m) => s + m.physicalChange, 0);
  await page
    .getByRole("button", { name: "Record Fabric Cut", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("the-good-fit-demo-v1")).orders.find(
        (o) => o.id === "AT-1001",
      ).fabricLines[0].consumed,
  );
  store = await getStore();
  assert.equal(
    store.movements
      .filter((m) => m.fabricId === "f2")
      .reduce((s, m) => s + m.physicalChange, 0),
    before - 3,
  );
  passed(
    "Fabric consumption reduces physical stock and releases reservation once",
  );
  await go("/staff/orders/" + sale.id);
  await page.getByRole("button", { name: "Cancel Order", exact: true }).click();
  await page
    .getByLabel("Cancellation Reason")
    .fill("The customer changed their fabric choice.");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await waitStatus(sale.id, "Cancelled");
  store = await getStore();
  assert.equal(
    store.orders.find((o) => o.id === sale.id).fabricLines[0].reserved,
    false,
  );
  passed("Cancellation releases the unused fabric reservation");
  await go("/staff/customers");
  await shot(
    "29-customers",
    "Customer Directory",
    "Senior Tailor / Admin",
    "/staff/customers",
    "Search contacts and create customer records without accounts.",
  );
  await go("/staff/customers/" + intake.customerId);
  await shot(
    "30-customer-detail",
    "Customer Details",
    "Senior Tailor / Admin",
    "/staff/customers/:customerId",
    "See contact information and measurements linked to permitted orders.",
  );
  await go("/staff/fittings");
  await shot(
    "31-fittings",
    "Fitting Appointment List",
    "Senior Tailor / Admin",
    "/staff/fittings",
    "Filter appointments and open the associated order.",
  );
  await go("/staff/designs");
  await shot(
    "32-design-management",
    "Design Management",
    "Senior Tailor / Admin",
    "/staff/designs",
    "Add, edit, publish, archive, and restore designs.",
  );
  await go("/staff/inventory");
  await shot(
    "33-inventory",
    "Fabric Inventory",
    "Senior Tailor / Admin",
    "/staff/inventory",
    "Read physical, reserved, and available metres from the ledger.",
  );
  await go("/staff/inventory/f2");
  await shot(
    "34-stock-history",
    "Fabric Movement History",
    "Senior Tailor / Admin",
    "/staff/inventory/:fabricId",
    "See opening stock, reservation, and the later cut transaction.",
  );
  await go("/staff/reports");
  await field("From").fill("2099-01-02");
  await field("Through").fill("2099-01-01");
  await page
    .getByRole("alert")
    .getByText(/Choose an end date/)
    .waitFor();
  assert.equal(await page.locator(".stat").count(), 0);
  await field("Through").fill("2099-01-02");
  await page.getByText(/No orders match/).waitFor();
  await clickButton("Clear Filters");
  await field("Service").selectOption("Repair Or Alteration");
  await field("Source").selectOption("In Store");
  await field("Order Status").selectOption("Ready For Collection");
  assert.deepEqual(await page.locator(".stat strong").allTextContents(), [
    "1",
    "1",
    "$25.00",
    "$10.00",
  ]);
  assert.equal(await page.locator("tbody tr").count(), 2);
  await clickButton("Clear Filters");
  passed(
    "Report filters validate periods and calculate selected payments, refunds and balances",
  );
  await shot(
    "35-reports",
    "Studio Reports",
    "Senior Tailor / Admin",
    "/staff/reports",
    "Filter orders and receipts by period, service, source or stage.",
  );
  await go("/staff/users");
  await shot(
    "36-staff-management",
    "Staff Management",
    "Senior Tailor / Admin",
    "/staff/users",
    "Manage roles and activation while protecting the final senior.",
  );
  await go("/staff/orders/new");
  await field("Search Customers").fill("70555014");
  await page.getByRole("button", { name: /Leila Haddad/ }).waitFor();
  await shot(
    "36a-customer-search",
    "Find A Customer",
    "Senior Tailor / Admin",
    "/staff/orders/new",
    "Search by name, phone or email. Select a contact before copying earlier measurements.",
  );
  await page.getByRole("button", { name: /Leila Haddad/ }).click();
  await field("Copy Measurements From").selectOption("AT-1001");
  assert.equal(await field("Chest (cm)").inputValue(), "92");
  await field("Chest (cm)").fill("96");
  await field("Garment").fill("New jacket");
  await field("Your Instructions").fill(
    "Use the earlier measurements with a wider chest.",
  );
  await clickButton("Submit Request");
  await page.getByRole("link", { name: "View Order Details" }).waitFor();
  store = await getStore();
  assert.equal(store.orders.at(-1).measurements[0].values.Chest, 96);
  assert.equal(store.orders[0].measurements[0].values.Chest, 92);
  passed("Copying measurements starts a separate editable order snapshot");
  await go("/staff/orders/new");
  await field("Search Customers").fill("omar@example.com");
  await page.getByRole("button", { name: /Omar Faris/ }).click();
  await page.getByLabel("Service Type").selectOption("Fabric Sale");
  await page.locator("select[name=fabricId]").selectOption("f4");
  await field("Required Metres").fill("1.25");
  await field("Record Full Payment And Hand Over Now").check();
  await field("Receipt Reference").fill("COUNTER-20");
  await page
    .locator(".request-layout button[type=submit]")
    .evaluate((el) => el.scrollIntoView({ block: "end" }));
  await page.evaluate(() => window.scrollBy(0, 40));
  await shot(
    "37-counter-sale",
    "Counter Fabric Sale",
    "Senior Tailor / Admin",
    "/staff/orders/new",
    "Take $20 for 1.25 m of cotton and record handover in one step.",
    { preserveScroll: true },
  );
  await clickButton("Confirm Counter Sale");
  await page.getByRole("heading", { name: "Counter Sale Complete." }).waitFor();
  store = await getStore();
  const counter = store.orders.at(-1);
  assert.equal(counter.status, "Collected");
  assert.equal(counter.payments[0].amount, 20);
  assert.equal(
    store.movements.filter((m) => m.orderId === counter.id).length,
    2,
  );
  passed("Counter payment and handover commit with one stock consumption");
  await go("/staff/orders/AT-1002");
  assert.equal(
    await page.getByRole("button", { name: "Approve & Queue" }).count(),
    0,
  );
  await clickButton("Place On Hold");
  await clickButton("Confirm");
  await page.getByText("Reason is required.").waitFor();
  await field("Hold Reason").fill("Confirm return address before inspection.");
  await clickButton("Confirm");
  await waitStatus("AT-1002", "On Hold");
  await page.getByRole("heading", { name: "On Hold", exact: true }).waitFor();
  assert.deepEqual(
    await page.locator('select[name="status"] option').allTextContents(),
    ["Awaiting Garment"],
  );
  await clickButton("Save Progress");
  await waitStatus("AT-1002", "Awaiting Garment");
  await page
    .getByRole("heading", { name: "Awaiting Garment", exact: true })
    .waitFor();
  await field("Next Stage").selectOption("Garment Received");
  await clickButton("Save Progress");
  await waitStatus("AT-1002", "Garment Received");
  await page.getByRole("button", { name: "Approve & Queue" }).waitFor();
  passed(
    "Hold requires a reason and resumes mailed work at the saved stage before arrival",
  );
  await go("/staff/orders/AT-1005");
  await field("Next Stage").selectOption("In Progress");
  await clickButton("Save Progress");
  await waitStatus("AT-1005", "In Progress");
  await page
    .getByRole("heading", { name: "In Progress", exact: true })
    .waitFor();
  await field("Next Stage").selectOption("Ready For Fitting");
  await clickButton("Save Progress");
  await page
    .getByRole("heading", { name: "Ready For Fitting", exact: true })
    .waitFor();
  await page.getByRole("tab", { name: "Fittings" }).click();
  const visitDate = new Date(Date.now() + 86400000 * 3)
    .toISOString()
    .slice(0, 10);
  await field("Appointment Date").fill(visitDate);
  await field("Appointment Time").fill("11:45");
  await clickButton("Schedule Fitting");
  await field("Customer Decision").selectOption("No Show");
  await clickButton("Save Fitting Outcome");
  await page.locator(".fitting-record").getByText("No Show").waitFor();
  await page.getByRole("button", { name: "Schedule Fitting" }).waitFor();
  assert.equal((await getStore()).orders[4].status, "Ready For Fitting");
  passed("A no-show preserves Ready For Fitting and allows a new visit");
  await go("/staff/inventory/f4");
  await field("Catalog Status").selectOption("Archived");
  await clickButton("Save Fabric Settings");
  await page.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("the-good-fit-demo-v1")).fabrics[3]
        .archived,
  );
  await go("/fabrics");
  assert.equal(
    await page.getByText("Everyday Cotton", { exact: true }).count(),
    0,
  );
  await go("/staff/orders/" + counter.id);
  await page.getByText("Everyday Cotton", { exact: true }).waitFor();
  passed(
    "Archiving hides the fabric from sale while preserving historical order details",
  );
  await go("/staff/designs");
  await field("Design Name").fill("Demo Coat");
  await field("Description").fill("Wool coat with a relaxed fit.");
  await clickButton("Save Design");
  await page.getByRole("heading", { name: "Demo Coat" }).waitFor();
  await go("/designs");
  await page.getByRole("heading", { name: "Demo Coat" }).waitFor();
  await go("/staff/designs");
  const coat = page
    .locator(".design-admin-row")
    .filter({ hasText: "Demo Coat" });
  await coat.getByRole("button", { name: "Archive", exact: true }).click();
  await clickButton("Confirm");
  await coat.getByText("Archived", { exact: true }).waitFor();
  await go("/designs");
  assert.equal(await page.getByText("Demo Coat", { exact: true }).count(), 0);
  passed("Publishing and archiving a design updates the public catalog");
  await go("/staff/users");
  await field("Full Name").fill("Sara Demo");
  await field("Email Address").fill("sara@example.com");
  await field("Temporary Password").fill("Tailor123!");
  await clickButton("Create Staff Account");
  await page.getByRole("heading", { name: "Sara Demo" }).waitFor();
  await page
    .locator(".staff-account")
    .filter({ hasText: "Sulaiman Hawwa" })
    .getByRole("button", { name: "Deactivate Account" })
    .click();
  await clickButton("Confirm");
  await page.getByText(/Review open assignments/).waitFor();
  await confirmAction("Activate Account");
  await page.getByText(/Review open assignments/).waitFor({ state: "hidden" });
  passed(
    "Senior creates a staff account and sees assignments when disabling and reactivating a helper",
  );
  await go("/staff/orders/AT-1001");
  const originalDate = await field("Expected Completion Date").inputValue();
  await field("Expected Completion Date").fill(day);
  await field("Revision Reason").fill("Extra finishing requested at the shop.");
  await clickButton("Save Agreement Revision");
  await page.waitForFunction(
    (value) =>
      JSON.parse(localStorage.getItem("the-good-fit-demo-v1")).orders[0]
        .expectedDate === value,
    day,
  );
  await page.getByRole("tab", { name: "History" }).click();
  const revised = await page.locator(".timeline li").first().innerText();
  assert.ok(
    revised.includes(originalDate) &&
      revised.includes(day) &&
      revised.includes("Extra finishing"),
  );
  await confirmAction("Revoke Tracking Link");
  await go("/track/private-at-1001-7f9c");
  assert.match(await page.getByRole("alert").innerText(), /revoked/);
  assert.equal(await page.locator(".tracking-result").count(), 0);
  passed(
    "Revised agreements retain both dates and a revoked private link stops displaying the order",
  );
  await logout();
  await go("/register");
  await field("Full Name").fill("Rana Demo");
  await field("Email Address").fill("customer@thegoodfit.demo");
  await field("Password").fill("Tailor123!");
  await clickButton("Create Account");
  await page.getByText(/already exists/).waitFor();
  assert.equal(await field("Full Name").inputValue(), "Rana Demo");
  await field("Email Address").fill("rana@example.com");
  await clickButton("Create Account");
  await page.waitForURL("**/my-orders");
  await go("/my-orders/AT-9999");
  await page.getByText("Order not found.").waitFor();
  await page.goBack();
  await page.waitForURL("**/my-orders");
  await page.goForward();
  await page.getByText("Order not found.").waitFor();
  await logout();
  passed(
    "Registration preserves invalid entries and creates a customer with working history navigation",
  );
  await go("/track");
  await shot(
    "38-tracking-entry",
    "Tracking Entry",
    "Public",
    "/track",
    "Enter a private code or paste the tracking URL.",
  );
  for (const [token, title] of [
    ["invalid-demo", "Invalid Tracking Link"],
    ["expired-demo", "Expired Tracking Link"],
    ["revoked-demo", "Revoked Tracking Link"],
  ]) {
    await go("/track/" + token);
    await page.getByRole("alert").waitFor();
    await shot(
      "39-" + token,
      title,
      "Public",
      "/track/:token",
      "A clear message explains why the private link cannot be opened.",
    );
  }
  await go("/unknown-page");
  await shot(
    "40-not-found",
    "Not Found",
    "Public",
    "/*",
    "Recover gracefully from an unknown route.",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await go("/");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await shot(
    "41-mobile-home",
    "Mobile Home",
    "Public",
    "/",
    "Browse the responsive studio on a phone.",
  );
  await page.getByRole("button", { name: "Open Navigation" }).click();
  await page
    .getByRole("link", { name: "Our Services", exact: true })
    .first()
    .click();
  await page.waitForURL("**/services");
  passed("Mobile public navigation opens and follows a route");
  await login("senior");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await shot(
    "42-mobile-dashboard",
    "Mobile Staff Dashboard",
    "Senior Tailor / Admin",
    "/staff",
    "Read the studio overview on a phone.",
  );
  await page.getByRole("button", { name: "Open Navigation" }).click();
  await page.waitForFunction(
    () =>
      document.querySelector(".sidebar.open")?.getBoundingClientRect().left ===
      0,
  );
  await shot(
    "43-mobile-navigation",
    "Mobile Staff Navigation",
    "Senior Tailor / Admin",
    "/staff",
    "A drawer exposes role-appropriate navigation.",
  );
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await page.waitForURL("**/staff/orders");
  await page.waitForFunction(
    () => document.querySelector(".sidebar").getBoundingClientRect().right <= 0,
  );
  await page
    .locator(".orders-panel .table-scroll")
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -96));
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await shot(
    "44-mobile-orders",
    "Mobile Order Table",
    "Senior Tailor / Admin",
    "/staff/orders",
    "Scroll the table within its container.",
    { preserveScroll: true },
  );
  passed("Mobile staff drawer and horizontally scrollable table remain usable");
  assert.deepEqual(errors, []);
  passed("No uncaught browser JavaScript errors");
  await fs.writeFile(
    "docs/screenshots/manifest.json",
    JSON.stringify(shots, null, 2),
  );
  await fs.writeFile(
    "docs/browser-verification.json",
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        baseUrl: base,
        viewport: { desktop: "1440 × 960", mobile: "390 × 844" },
        checks,
        consoleErrors: errors,
        screenshots: shots.length,
      },
      null,
      2,
    ),
  );
  console.log(
    `Verified ${checks.length} journeys; saved ${shots.length} screenshots.`,
  );
} catch (error) {
  console.error(
    await page.evaluate(() => ({
      viewport: innerWidth,
      scroll: document.documentElement.scrollWidth,
      overflow: [...document.querySelectorAll("body *")]
        .filter((e) => e.getBoundingClientRect().right > innerWidth + 2)
        .slice(0, 25)
        .map((e) => ({
          tag: e.tagName,
          cls: e.className,
          right: e.getBoundingClientRect().right,
        })),
    })),
  );
  await fs.mkdir("tmp", { recursive: true });
  await page.screenshot({
    path: "tmp/verification-failure.png",
    fullPage: true,
  });
  console.error(error);
  console.error("Browser errors:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
