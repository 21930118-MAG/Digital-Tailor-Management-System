import { chromium } from "@playwright/test";
import { demoLogins } from "../src/mocks/demoAccounts.js";
import assert from "node:assert/strict";
import { withStudio } from "../tests/integration/harness.js";
import { one } from "../server/db/pool.js";

await withStudio(async (url, pool) => {
  const browser = await chromium.launch();
  try {
    const errors = [];
    async function open(path) {
      const p = await browser.newPage();
      p.setDefaultTimeout(8000);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (r.url().includes("/api/") && r.status() >= 400)
          errors.push(new URL(r.url()).pathname + " " + r.status());
      });
      await p.goto(url + path);
      return p;
    }
    async function login(role) {
      const page = await open("/login");
      await page.getByLabel("Email Address").fill(demoLogins[role].email);
      await page.getByLabel("Password", { exact: true }).fill("Tailor123!");
      await page.getByRole("button", { name: "Sign In", exact: true }).click();
      await page.waitForURL(
        url + (role === "customer" ? "/my-orders" : "/staff"),
      );
      assert.equal(
        await page.evaluate(() => localStorage.getItem("the-good-fit-demo-v1")),
        null,
        "Build with VITE_USE_MOCK_API=false before verifying the API.",
      );
      return page;
    }
    const buyer = await login("customer");
    await buyer.goto(url + "/request-order?design=d1");
    await buyer
      .getByLabel("Garment", { exact: true })
      .fill("MySQL test blazer");
    await buyer.getByLabel("Your Instructions").fill("Comfortable fit");
    await buyer
      .getByRole("button", { name: "Submit Request", exact: true })
      .click();
    const ref = await buyer.locator(".confirmation strong").first().innerText();
    const track = await buyer
      .getByRole("link", { name: "Open Private Tracking" })
      .getAttribute("href");
    assert.match(track, /^\/track\/[a-zA-Z0-9_-]{43}$/);
    const row = await one(
      pool,
      "SELECT garment FROM orders WHERE order_reference=?",
      [ref],
    );
    assert.equal(row.garment, "MySQL test blazer");
    await buyer.reload();
    await buyer.goto(url + "/my-orders");
    await buyer.getByRole("link", { name: ref, exact: true }).waitFor();
    console.log("PASS Customer request persists in MySQL across reloads");
    const senior = await login("senior");
    await senior.goto(url + "/staff/orders/" + ref);
    await senior.getByLabel("Agreed Price (USD)", { exact: true }).fill("130");
    await senior
      .getByLabel("Expected Completion Date", { exact: true })
      .fill("2099-05-05");
    await senior.locator('select[name="assignedTo"]').selectOption("a2");
    await senior.getByRole("button", { name: "Approve & Queue" }).click();
    await senior
      .getByRole("heading", { name: "Queued", exact: true })
      .waitFor();
    const helper = await login("helper");
    await helper.goto(url + "/staff/orders/new");
    const search = helper.getByLabel("Search Customers");
    await search.fill("no such person");
    await helper.getByText(/No matches/).waitFor();
    await search.fill("70555");
    await helper.getByRole("button", { name: /Leila Haddad/ }).click();
    await helper.getByLabel("Copy Measurements From").selectOption("AT-1001");
    assert.equal(await helper.getByLabel("Chest (cm)").inputValue(), "92");
    await helper.getByRole("button", { name: "Change Customer" }).click();
    await search.fill("omar@example.com");
    await helper.getByRole("button", { name: /Omar Faris/ }).click();
    assert.equal(await helper.getByLabel("Chest (cm)").inputValue(), "");
    await helper.getByLabel("Garment", { exact: true }).fill("Test coat");
    await helper.getByLabel("Your Instructions").fill("Test customer lookup");
    await helper.getByRole("button", { name: "Save Intake Draft" }).click();
    const draft = await helper
      .locator(".confirmation strong")
      .first()
      .innerText();
    assert.equal(
      (
        await one(
          pool,
          "SELECT customer_id FROM orders WHERE order_reference=?",
          [draft],
        )
      ).customer_id,
      "c2",
    );
    console.log(
      "PASS Search by phone and email, change selection and save the correct customer",
    );
    await helper.goto(url + "/staff/orders/" + ref);
    await helper.getByLabel("Next Stage").selectOption("In Progress");
    await helper.getByRole("button", { name: "Save Progress" }).click();
    await helper
      .getByRole("heading", { name: "In Progress", exact: true })
      .waitFor();
    const guest = await open(track);
    assert.match(
      await guest.locator(".tracking-result").innerText(),
      /In Progress/,
    );
    console.log(
      "PASS Separate senior, helper and guest sessions see the same job",
    );
    await senior.goto(url + "/staff/inventory/f1");
    await senior.getByLabel("Movement Type").selectOption("Delivery");
    await senior.getByLabel("Physical Change (Metres)").fill("2.25");
    await senior.getByLabel("Reason", { exact: true }).fill("MySQL delivery");
    await senior.getByRole("button", { name: "Record Movement" }).click();
    await senior
      .getByRole("cell")
      .filter({ hasText: "Delivery: MySQL delivery" })
      .waitFor();
    const totals = await one(
      pool,
      "SELECT SUM(on_hand_delta_m) AS physical FROM stock_movements WHERE fabric_id='f1'",
    );
    assert.equal(Number(totals.physical), 26.25);
    await senior.goto(url + "/staff/reports");
    await senior.getByRole("heading", { name: "The Studio Report" }).waitFor();
    assert.equal(await senior.getByText("Reset Demo Data").count(), 0);
    for (const page of [buyer, helper, senior]) {
      await page.getByRole("link", { name: "My Account", exact: true }).click();
      await page.getByRole("heading", { name: "My Account" }).waitFor();
    }
    await buyer.getByLabel("Phone", { exact: true }).fill("70123400");
    await buyer
      .getByLabel("Profile Photo")
      .setInputFiles("public/images/denim.jpg");
    await buyer.getByRole("button", { name: "Remove Photo" }).waitFor();
    await buyer.getByRole("button", { name: "Save Profile" }).click();
    await buyer.getByText("Changes saved successfully.").waitFor();
    await buyer.reload();
    assert.equal(
      await buyer.getByLabel("Phone", { exact: true }).inputValue(),
      "70123400",
    );
    assert.equal(
      await buyer.locator(".profile-picture img").evaluate(async (img) => {
        await img.decode();
        return img.naturalWidth;
      }),
      192,
    );
    await buyer.getByRole("button", { name: "Remove Photo" }).click();
    await buyer.getByRole("button", { name: "Save Profile" }).click();
    await buyer.getByText("Changes saved successfully.").waitFor();
    await buyer.reload();
    await buyer.getByRole("button", { name: "Add Photo" }).waitFor();
    await helper
      .getByLabel("Current Password", { exact: true })
      .fill("Tailor123!");
    await helper.getByLabel("New Password", { exact: true }).fill("Helper456!");
    await helper.getByLabel("Confirm New Password").fill("Helper456!");
    await helper.getByRole("button", { name: "Update Password" }).click();
    await helper.getByText("Changes saved successfully.").waitFor();
    console.log(
      "PASS All roles access My Account, customer photo and phone persist, helper updates password",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS Stock changes are saved in MySQL and database reports omit demo reset",
    );
  } finally {
    await browser.close();
  }
});
