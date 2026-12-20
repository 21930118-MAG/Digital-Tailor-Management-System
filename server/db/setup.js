import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { configuration } from "../config.js";
import { createPool, one, query, transaction } from "./pool.js";
import { createSeedData } from "../../src/mocks/seedData.js";
import { staffUpdates } from "../../src/mocks/demoAccounts.js";
import { code, sqlTime, check } from "../common.js";
import { hashPassword, issueLink } from "../security.js";

export const tables = [
  "customers",
  "user_accounts",
  "designs",
  "fabrics",
  "orders",
  "measurements",
  "fittings",
  "order_events",
  "order_fabric_lines",
  "stock_movements",
  "payments",
  "tracking_links",
];

export async function installSchema(pool) {
  const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  for (const statement of sql
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean))
    await pool.query(statement);
  await upgradeProfileColumns(pool);
}

// Existing installations keep the same accounts, IDs and relationships.
export async function upgradeProfileColumns(pool) {
  const columns = await query(
    pool,
    "SELECT COLUMN_NAME AS fieldName FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='user_accounts'",
  );
  const existing = new Set(columns.map((c) => c.fieldName));
  const additions = [];
  if (!existing.has("staff_phone"))
    additions.push("ADD COLUMN staff_phone VARCHAR(40) NOT NULL DEFAULT ''");
  if (!existing.has("avatar")) additions.push("ADD COLUMN avatar MEDIUMBLOB");
  if (additions.length)
    await pool.query("ALTER TABLE user_accounts " + additions.join(", "));
}

export async function isEmpty(db) {
  for (const table of tables)
    if (await one(db, "SELECT 1 FROM " + table + " LIMIT 1")) return false;
  return true;
}

async function addFabric(db, f) {
  await query(
    db,
    "INSERT INTO fabrics (fabric_id,name,material,color,description,image_path,price_per_m,reorder_level_m) VALUES (?,?,?,?,?,?,?,?)",
    [
      f.id,
      f.name,
      f.material,
      f.color,
      f.description,
      f.image,
      f.price,
      f.threshold,
    ],
  );
}

// Apply only the changed fixtures, retaining account IDs, passwords and all prior ledger entries.
export async function refreshDemo(db) {
  const seed = createSeedData();
  check(
    await one(
      db,
      "SELECT account_id FROM user_accounts WHERE account_id='a3' FOR UPDATE",
    ),
    "Use db:seed first on an empty development database.",
  );
  for (const { id, previous, name, email } of staffUpdates)
    await query(
      db,
      "UPDATE user_accounts SET name=?,email=? WHERE account_id=? AND email=?",
      [name, email, id, previous],
    );
  for (const fabric of seed.fabrics.filter((f) =>
    ["f5", "f6", "f7"].includes(f.id),
  )) {
    if (
      await one(db, "SELECT fabric_id FROM fabrics WHERE fabric_id=?", [
        fabric.id,
      ])
    )
      continue;
    await addFabric(db, fabric);
    const m = seed.movements.find((m) => m.fabricId === fabric.id);
    await query(
      db,
      `INSERT INTO stock_movements
      (movement_id,fabric_id,recorded_by_account_id,movement_type,on_hand_delta_m,reserved_delta_m,reason)
      VALUES (?,?,?,'opening_stock',?,0,?)`,
      [m.id, m.fabricId, m.actorId, m.physicalChange, m.reason],
    );
  }
}

export async function seed(db, secret) {
  check(
    await isEmpty(db),
    "Seed skipped. This database already contains records.",
    409,
  );
  const data = createSeedData();
  for (const c of data.customers)
    await query(
      db,
      "INSERT INTO customers (customer_id,name,email,phone,notes,created_at) VALUES (?,?,?,?,?,?)",
      [c.id, c.name, c.email, c.phone, c.notes, sqlTime(c.createdAt)],
    );
  for (const a of data.accounts)
    await query(
      db,
      "INSERT INTO user_accounts (account_id,customer_id,name,email,password_hash,role) VALUES (?,?,?,?,?,?)",
      [
        a.id,
        a.customerId ?? null,
        a.name,
        a.email,
        await hashPassword(a.password),
        a.role,
      ],
    );
  for (const d of data.designs)
    await query(
      db,
      "INSERT INTO designs (design_id,name,description,category,image_path,is_active,archived) VALUES (?,?,?,?,?,?,?)",
      [
        d.id,
        d.name,
        d.description,
        d.category,
        d.image,
        d.published,
        d.archived,
      ],
    );
  for (const f of data.fabrics) await addFabric(db, f);
  for (const o of data.orders) {
    const key = Number(o.id.slice(3));
    await query(
      db,
      `INSERT INTO orders (order_id,order_reference,customer_id,design_id,created_by_account_id,assigned_account_id,
        order_type,channel,status,garment,intake_method,notes,expected_completion_date,agreed_total,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        key,
        o.id,
        o.customerId,
        o.designId,
        o.createdBy,
        o.assignedTo,
        code(o.type),
        code(o.source),
        code(o.status),
        o.garment,
        o.intakeMethod,
        o.instructions,
        o.expectedDate,
        o.price,
        sqlTime(o.createdAt),
      ],
    );
    for (const l of o.fabricLines)
      await query(
        db,
        "INSERT INTO order_fabric_lines (line_id,order_id,fabric_id,quantity_m,unit_price_per_m) VALUES (?,?,?,?,?)",
        [l.id, key, l.fabricId, l.quantity, l.pricePerMetre],
      );
    for (const m of o.measurements)
      for (const [name, value] of Object.entries(m.values))
        await query(
          db,
          "INSERT INTO measurements (measurement_id,order_id,recorded_by_account_id,measure_name,value_cm,revision_no,recorded_at) VALUES (UUID(),?,?,?,?,?,?)",
          [key, m.actorId, name, value, m.revisionNo, sqlTime(m.time)],
        );
    for (const f of o.fittings)
      await query(
        db,
        "INSERT INTO fittings (fitting_id,order_id,recorded_by_account_id,scheduled_at,attended_at,outcome,feedback,recorded_at) VALUES (?,?,?,?,?,?,?,?)",
        [
          f.id,
          key,
          f.actorId,
          f.date + " " + f.time,
          f.attendedAt ? sqlTime(f.attendedAt) : null,
          code(f.outcome),
          f.notes,
          sqlTime(f.recordedAt || o.createdAt),
        ],
      );
    for (const e of o.history)
      await query(
        db,
        "INSERT INTO order_events (order_id,recorded_by_account_id,event_type,occurred_at,to_status,note) VALUES (?,?,?,?,?,?)",
        [key, e.actorId, e.action, sqlTime(e.time), code(o.status), e.note],
      );
    for (const p of o.payments)
      await query(
        db,
        "INSERT INTO payments (payment_id,order_id,recorded_by_account_id,entry_type,amount,method,receipt_reference,paid_at,request_key) VALUES (?,?,?,?,?,?,?,?,?)",
        [
          p.id,
          key,
          p.actorId,
          code(p.kind),
          p.amount,
          code(p.method),
          p.reference,
          sqlTime(p.time),
          "seed-" + p.id,
        ],
      );
    await issueLink(db, key, secret);
  }
  for (const m of data.movements)
    await query(
      db,
      "INSERT INTO stock_movements (movement_id,fabric_id,line_id,recorded_by_account_id,movement_type,on_hand_delta_m,reserved_delta_m,reason,occurred_at) VALUES (?,?,?,?,?,?,?,?,?)",
      [
        m.id,
        m.fabricId,
        m.lineId,
        m.actorId,
        m.lineId ? "reservation" : "opening_stock",
        m.physicalChange,
        m.reservationChange,
        m.reason,
        sqlTime(m.time),
      ],
    );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const config = configuration();
  const pool = createPool(config);
  try {
    if (process.argv.includes("--refresh-demo")) {
      check(
        config.NODE_ENV !== "production",
        "Demo updates are disabled in production.",
      );
      await transaction(pool, refreshDemo);
      console.log("Updated starter staff details and missing fabrics.");
    } else if (process.argv.includes("--seed")) {
      check(
        config.NODE_ENV !== "production",
        "Demo accounts are disabled in production.",
      );
      await transaction(pool, (db) => seed(db, config.TRACKING_SECRET));
      console.log(
        "Inserted fictional data into an empty development database.",
      );
    } else {
      await installSchema(pool);
      console.log("All 12 Good Fit tables are ready.");
    }
  } catch (error) {
    console.error(error.code || error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
