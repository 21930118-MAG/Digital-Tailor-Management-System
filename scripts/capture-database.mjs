import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { one, query } from "../server/db/pool.js";
import { tables } from "../server/db/setup.js";
import { withStudio } from "../tests/integration/harness.js";

// Explicit projections keep password hashes, photos, and private link data out of the images.
const views = {
  customers: ["customer_id, name, phone, email, notes", "customer_id"],
  user_accounts: [
    "account_id, customer_id, name, email, role, is_active",
    "account_id",
  ],
  designs: [
    "design_id, name, category, description, is_active, archived",
    "design_id",
  ],
  fabrics: [
    "fabric_id, name, material, color, price_per_m, reorder_level_m, is_active",
    "fabric_id",
  ],
  orders: [
    "order_id, order_reference, customer_id, order_type, channel, status, assigned_account_id, agreed_total",
    "order_id",
  ],
  measurements: [
    "order_id, measure_name, value_cm, revision_no, recorded_by_account_id, recorded_at",
    "order_id, revision_no, measure_name",
  ],
  fittings: [
    "fitting_id, order_id, scheduled_at, outcome, feedback, recorded_by_account_id",
    "order_id, scheduled_at",
  ],
  order_events: [
    "order_id, event_type, to_status, occurred_at, recorded_by_account_id, note",
    "order_id, occurred_at",
  ],
  order_fabric_lines: [
    "line_id, order_id, fabric_id, quantity_m, unit_price_per_m",
    "order_id, line_id",
  ],
  stock_movements: [
    "fabric_id, line_id, movement_type, on_hand_delta_m, reserved_delta_m, reason, recorded_by_account_id",
    "fabric_id, occurred_at, movement_id",
  ],
  payments: [
    "payment_id, order_id, entry_type, amount, method, receipt_reference, paid_at",
    "order_id, payment_id",
  ],
  tracking_links: [
    "order_id, issued_at, expires_at, revoked_at",
    "order_id, issued_at",
  ],
};
assert.deepEqual(Object.keys(views), tables);

const font = await readFile(
  "node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  "base64",
);
const logo = await readFile("public/favicon.svg", "base64");
const layout = `<!doctype html><meta charset="utf-8">
<style>
  @font-face { font-family: DM; src: url(data:font/woff2;base64,${font}); font-weight: 100 900 }
  body { margin: 0; background: #f7f6fc; color: #242136; font: 17px DM, sans-serif }
  main { padding: 32px 40px 40px; min-width: max-content }
  header, section { display: flex; align-items: center; gap: 12px }
  header { font-size: 18px; color: #625a76 }
  b { color: #351768; font-size: 22px; letter-spacing: -.6px }
  header span { border-left: 1px solid #ccc6df; padding-left: 16px; margin-left: 4px }
  header small { margin-left: auto; font-weight: 650; letter-spacing: .7px; color: #5b21b6 }
  section { margin: 22px 0 18px }
  h1 { font-size: 38px; letter-spacing: -1px; line-height: 1.2; margin: 0 }
  aside { background: #eae3ff; color: #55219e; border-radius: 24px; padding: 5px 13px; font-weight: 650; font-size: 15px }
  article { border-radius: 14px; overflow: hidden; background: white; box-shadow: 0 0 0 1px #ded9ef, 0 5px 15px #29194d08 }
  pre, th { font: 16px/1.6 Consolas, monospace }
  pre { margin: 0; padding: 18px 22px; color: #f5f2ff; background: #2c2047 }
  strong { color: #d9baff }
  table { border-spacing: 0; width: 100%; font-variant-numeric: tabular-nums }
  td, th { text-align: left; padding: 13px 17px; white-space: nowrap }
  th { background: #ede9f8; color: #45336c; font-weight: bold }
  td { border-top: 1px solid #ece9f5 }
  td:first-child { color: #5420a9; font-weight: 700 }
  tr:nth-child(even) { background: #faf9fd }
  .number { text-align: right }
  .null { font: italic 15px Consolas, monospace; color: #786e89 }
</style>
<main>
  <header><img width="38" height="38" src="data:image/svg+xml;base64,${logo}"><b>The Good Fit</b><span></span><small></small></header>
  <section><h1></h1><aside></aside></section>
  <article><pre></pre><table><thead></thead><tbody></tbody></table></article>
</main>`;

await withStudio(async (url, pool) => {
  const { version } = await one(pool, "SELECT VERSION() AS version");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1380, height: 360 },
    });
    for (const [i, table] of tables.entries()) {
      const [columns, order] = views[table];
      const sql = `SELECT ${columns}\nFROM ${table} ORDER BY ${order};`;
      const rows = await query(pool, sql);
      assert.ok(rows.length, `No demo rows for ${table}`);
      assert.deepEqual(Object.keys(rows[0]), columns.split(", "));
      const index = String(i + 1).padStart(2, "0");
      await page.setContent(layout);
      const width = await page.evaluate(
        async ({ version, index, total, table, sql, rows }) => {
          const find = (selector) => document.querySelector(selector);
          find("header span").textContent = `MySQL ${version}  ·  Sample data`;
          find("small").textContent = `TABLE ${index} / ${total}`;
          find("h1").textContent = table;
          find("aside").textContent =
            rows.length + (rows.length === 1 ? " row" : " rows");
          // SQL comes exclusively from the fixed list above. Record values are plain text.
          find("pre").innerHTML = sql.replace(
            /SELECT|FROM|ORDER BY/g,
            "<strong>$&</strong>",
          );
          const fields = Object.keys(rows[0]);
          const heading = find("thead").insertRow();
          for (const field of fields)
            heading.appendChild(document.createElement("th")).textContent =
              field;
          for (const row of rows) {
            const tr = find("tbody").insertRow();
            fields.forEach((field, j) => {
              const td = tr.insertCell();
              td.textContent = row[field] ?? "NULL";
              if (row[field] === null) td.classList.add("null");
              if (/(_m|_cm|_total|^amount)$/.test(field)) {
                heading.cells[j].classList.add("number");
                td.classList.add("number");
              }
            });
          }
          await document.fonts.ready;
          return document.documentElement.scrollWidth;
        },
        { version, index, total: tables.length, table, sql, rows },
      );
      await page.setViewportSize({ width, height: 360 });
      const displayed = await page.locator("tbody td").allTextContents();
      assert.deepEqual(
        displayed,
        rows.flatMap((r) => Object.values(r).map((v) => String(v ?? "NULL"))),
      );
      const path = `docs/screenshots/database/${index}-${table}.png`;
      await page.locator("main").screenshot({ path });
      console.log(path, rows.length, "rows");
    }
  } finally {
    await browser.close();
  }
});
