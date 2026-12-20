import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const base = process.env.APP_URL || "http://127.0.0.1:4173";
await fs.mkdir("tmp/appearance", { recursive: true });
const results = [];
let focusChecks = 0;
async function checkFocus(route) {
  if (route === "/staff/orders/new") {
    const quantity = page.locator('input[name="quantity"]');
    assert.ok(await quantity.isDisabled());
    await page.locator('select[name="fabricId"]').selectOption("f1");
    assert.ok(await quantity.isEnabled());
  }
  const fields = await page
    .locator("input:visible, select:visible, textarea:visible")
    .all();
  for (const field of fields) {
    await field.focus();
    const correct = await field.evaluate((el) => {
      const box = el.closest(".search-field") || el;
      const style = getComputedStyle(box);
      return (
        document.activeElement === el &&
        style.outlineStyle === "solid" &&
        style.outlineWidth === "2px" &&
        style.outlineOffset === "-1px" &&
        (box === el || getComputedStyle(el).outlineStyle === "none")
      );
    });
    assert.ok(
      correct,
      `Misaligned focus on ${route}: ${await field.evaluate((el) => el.name || el.ariaLabel)}`,
    );
    focusChecks++;
  }
}
for (const width of [1440, 1280, 1024, 768, 390, 320]) {
  await page.setViewportSize({ width, height: 1000 });
  for (const route of ["/", "/designs", "/fabrics", "/login"]) {
    await page.goto(base + route);
    await page.locator("main").waitFor();
    await page.locator(".loading").waitFor({ state: "hidden" });
    await page.evaluate(() => document.fonts.ready);
    const result = await page.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
      body: parseFloat(getComputedStyle(document.body).fontSize),
      paragraph: document.querySelector("main p")
        ? parseFloat(
            getComputedStyle(document.querySelector("main p")).fontSize,
          )
        : null,
    }));
    results.push({ route, ...result });
    if ([1440, 390].includes(width))
      await page.screenshot({
        path: `tmp/appearance/${width}-${route === "/" ? "home" : route.slice(1)}.png`,
      });
    await checkFocus(route);
  }
}
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(base + "/login");
await page
  .getByRole("button", { name: "Enter As Senior Tailor / Admin", exact: true })
  .click();
await page.waitForURL("**/staff");
for (const width of [1440, 1280, 1024, 768, 390, 320]) {
  await page.setViewportSize({ width, height: 1000 });
  for (const route of [
    "/staff",
    "/staff/orders",
    "/staff/orders/AT-1001",
    "/staff/inventory",
    "/staff/customers",
    "/staff/orders/new",
    "/staff/inventory/f1",
    "/staff/reports",
    "/staff/users",
    "/staff/account",
  ]) {
    await page.goto(base + route);
    await page.locator("main").waitFor();
    await page.locator(".loading").waitFor({ state: "hidden" });
    await page.evaluate(() => document.fonts.ready);
    results.push({
      route,
      ...(await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        table: document.querySelector("td")
          ? parseFloat(getComputedStyle(document.querySelector("td")).fontSize)
          : null,
        paragraph: document.querySelector("main p")
          ? parseFloat(
              getComputedStyle(document.querySelector("main p")).fontSize,
            )
          : null,
      }))),
    });
    if ([1440, 390].includes(width))
      await page.screenshot({
        path: `tmp/appearance/${width}-${route.replaceAll("/", "-").slice(1)}.png`,
      });
    await checkFocus(route);
  }
}
for (const result of results) {
  assert.equal(
    result.scroll,
    result.width,
    `${result.route} overflows at ${result.width}px`,
  );
  if (result.body)
    assert.ok(result.body >= 16, "Body text must be at least 16px");
  if (result.table)
    assert.ok(result.table >= 16, "Table text must be at least 16px");
  if (result.paragraph)
    assert.ok(result.paragraph >= 14, "Supporting text must be at least 14px");
}
await fs.writeFile(
  "docs/responsive-verification.json",
  JSON.stringify(
    {
      checkedAt: new Date().toISOString(),
      checks: results.length,
      focusChecks,
      results,
    },
    null,
    2,
  ),
);
console.log(
  `PASS ${results.length} responsive page checks at 320, 390, 768, 1024, 1280, and 1440 px. No page overflow; table text is 16 px.`,
);
console.log(`PASS ${focusChecks} field focus checks.`);
await browser.close();
