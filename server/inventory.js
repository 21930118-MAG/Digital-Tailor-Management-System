import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query, one } from "./db/pool.js";
import {
  check,
  code,
  label,
  id,
  textField,
  decimal,
  positive,
  requestKey,
  localImage,
  cents,
  timestamp,
} from "./common.js";

export async function designs(db, all = false) {
  const rows = await query(
    db,
    "SELECT design_id AS id,name,description,category,image_path AS image,is_active,archived FROM designs" +
      (all ? "" : " WHERE is_active=1 AND archived=0") +
      " ORDER BY design_id",
  );
  return rows.map(({ is_active, archived, ...d }) => ({
    ...d,
    published: Boolean(is_active),
    archived: Boolean(archived),
  }));
}
export async function saveDesign(db, input) {
  const d = z
    .object({
      id: id.optional(),
      name: textField(150),
      description: textField(),
      category: textField(100),
      image: localImage.default("/images/blazer.jpg"),
      published: z.boolean(),
      archived: z.boolean(),
    })
    .parse(input);
  const key = d.id ?? randomUUID();
  const values = [
    d.name,
    d.description,
    d.category,
    d.image,
    d.published,
    d.archived,
    key,
  ];
  if (d.id) {
    const result = await query(
      db,
      "UPDATE designs SET name=?,description=?,category=?,image_path=?,is_active=?,archived=? WHERE design_id=?",
      values,
    );
    check(result.affectedRows, "Design not found.", 404);
  } else
    await query(
      db,
      "INSERT INTO designs (name,description,category,image_path,is_active,archived,design_id) VALUES (?,?,?,?,?,?,?)",
      values,
    );
  return { ...d, id: key };
}

const fabricColumns =
  "f.fabric_id AS id,f.name,f.description,f.color,f.material,f.image_path AS image,f.is_active,f.price_per_m,f.reorder_level_m";
const totals = `SELECT fabric_id, SUM(on_hand_delta_m) AS physical, SUM(reserved_delta_m) AS reserved
  FROM stock_movements GROUP BY fabric_id`;
export async function fabrics(db, { archived = false, history = false } = {}) {
  const rows = await query(
    db,
    `SELECT ${fabricColumns},s.physical,s.reserved
    FROM fabrics f LEFT JOIN (${totals}) s ON s.fabric_id=f.fabric_id
    ${archived ? "" : "WHERE f.is_active=1"} ORDER BY f.fabric_id`,
  );
  const movements = history
    ? await query(
        db,
        `SELECT m.movement_id AS id,m.fabric_id AS fabricId,m.line_id AS lineId,
    m.recorded_by_account_id AS actorId,m.movement_type AS kind,m.reason,m.occurred_at,
    m.on_hand_delta_m,m.reserved_delta_m,o.order_reference AS orderId
    FROM stock_movements m LEFT JOIN order_fabric_lines l ON l.line_id=m.line_id LEFT JOIN orders o ON o.order_id=l.order_id
    ORDER BY m.occurred_at,m.movement_id`,
      )
    : [];
  const byFabric = new Map();
  for (const {
    occurred_at,
    on_hand_delta_m,
    reserved_delta_m,
    kind,
    ...m
  } of movements) {
    if (!byFabric.has(m.fabricId)) byFabric.set(m.fabricId, []);
    byFabric
      .get(m.fabricId)
      .push({
        ...m,
        kind: label(kind),
        time: timestamp(occurred_at),
        physicalChange: Number(on_hand_delta_m),
        reservationChange: Number(reserved_delta_m),
      });
  }
  return rows.map(
    ({
      price_per_m,
      reorder_level_m,
      physical,
      reserved,
      is_active,
      ...f
    }) => ({
      ...f,
      price: Number(price_per_m),
      threshold: Number(reorder_level_m),
      archived: !is_active,
      physical: Number(physical),
      reserved: Number(reserved),
      available: (cents(physical) - cents(reserved)) / 100,
      ...(history ? { movements: byFabric.get(f.id) || [] } : {}),
    }),
  );
}

const details = {
  name: textField(150),
  material: textField(100),
  color: textField(100),
  description: textField(),
};
const settings = {
  price: positive,
  threshold: decimal.refine((n) => n >= 0, "Threshold must be nonnegative."),
};
export async function createFabric(db, input) {
  const f = z
    .object({
      ...details,
      ...settings,
      image: localImage.default("/images/linen.jpg"),
    })
    .parse(input);
  const key = randomUUID();
  await query(
    db,
    `INSERT INTO fabrics (fabric_id,name,material,color,description,image_path,price_per_m,reorder_level_m)
    VALUES (?,?,?,?,?,?,?,?)`,
    [
      key,
      f.name,
      f.material,
      f.color,
      f.description,
      f.image,
      f.price,
      f.threshold,
    ],
  );
  return {
    ...f,
    id: key,
    archived: false,
    physical: 0,
    reserved: 0,
    available: 0,
  };
}
export async function updateFabric(db, input) {
  const f = z
    .object(details)
    .partial()
    .extend({ ...settings, fabricId: id, archived: z.boolean().optional() })
    .parse(input);
  const result = await query(
    db,
    `UPDATE fabrics SET name=COALESCE(?,name),material=COALESCE(?,material),
    color=COALESCE(?,color),description=COALESCE(?,description),is_active=COALESCE(?,is_active),
    price_per_m=?,reorder_level_m=? WHERE fabric_id=?`,
    [
      f.name ?? null,
      f.material ?? null,
      f.color ?? null,
      f.description ?? null,
      f.archived === undefined ? null : !f.archived,
      f.price,
      f.threshold,
      f.fabricId,
    ],
  );
  check(result.affectedRows, "Fabric not found.", 404);
  return (await fabrics(db, { archived: true })).find(
    (item) => item.id === f.fabricId,
  );
}

// Every inventory writer locks the same fabric rows in the same order.
// Aggregate totals are read only after the lock has been acquired.
export async function lockFabrics(db, lines) {
  const locked = new Map();
  for (const key of [...new Set(lines.map((l) => l.fabricId))].sort()) {
    const f = await one(
      db,
      "SELECT fabric_id,price_per_m,is_active FROM fabrics WHERE fabric_id=? FOR UPDATE",
      [key],
    );
    // Case-insensitive collations must not create two in-memory balances for one row.
    check(f?.fabric_id === key, "Fabric not found.", 404);
    const totals = await one(
      db,
      `SELECT COALESCE(SUM(on_hand_delta_m),0) AS physical,
      COALESCE(SUM(reserved_delta_m),0) AS reserved, COUNT(*) AS entries FROM stock_movements WHERE fabric_id=?`,
      [key],
    );
    locked.set(key, {
      id: key,
      price: Number(f.price_per_m),
      active: Boolean(f.is_active),
      physical: cents(totals.physical),
      reserved: cents(totals.reserved),
      entries: Number(totals.entries),
    });
  }
  return locked;
}

async function movement(
  db,
  f,
  actor,
  kind,
  physical,
  reserved,
  reason,
  line = null,
  key = null,
) {
  f.physical += physical;
  f.reserved += reserved;
  check(
    f.physical >= f.reserved && f.reserved >= 0,
    "Insufficient available fabric or invalid stock balance.",
    409,
  );
  await query(
    db,
    `INSERT INTO stock_movements (movement_id,fabric_id,line_id,recorded_by_account_id,movement_type,
    on_hand_delta_m,reserved_delta_m,reason,request_key) VALUES (?,?,?,?,?,?,?,?,?)`,
    [
      randomUUID(),
      f.id,
      line,
      actor.id,
      kind,
      physical / 100,
      reserved / 100,
      reason,
      key,
    ],
  );
}
export async function postLines(db, actor, lines, kind, locked) {
  const stock = locked ?? (await lockFabrics(db, lines));
  for (const line of lines) {
    const f = stock.get(line.fabricId);
    const units = cents(line.quantity);
    const reason = {
      reservation: "Order Confirmation",
      release: "Cancellation Release",
      cut: "Fabric Cut",
      sale: "Fabric Sold",
    }[kind];
    if (kind === "reservation")
      check(f.active, "An archived fabric cannot be reserved.", 409);
    await movement(
      db,
      f,
      actor,
      kind,
      ["cut", "sale"].includes(kind) ? -units : 0,
      kind === "reservation" ? units : -units,
      reason,
      line.id,
    );
  }
}
export async function recordStock(db, input, actor) {
  const v = z
    .object({
      fabricId: id,
      kind: z.enum(["Opening Stock", "Delivery", "Consumption", "Correction"]),
      physicalChange: decimal,
      reason: textField(),
      idempotencyKey: requestKey,
    })
    .parse(input);
  const f = (await lockFabrics(db, [v])).get(v.fabricId);
  const units = cents(v.physicalChange);
  check(units !== 0, "A stock change cannot be zero.");
  if (v.kind === "Opening Stock")
    check(!f.entries, "Opening stock has already been recorded.", 409);
  if (v.kind === "Consumption")
    check(units < 0, "Consumption must reduce stock.");
  if (["Delivery", "Opening Stock"].includes(v.kind))
    check(units > 0, "Enter a positive stock quantity.");
  await movement(
    db,
    f,
    actor,
    code(v.kind),
    units,
    0,
    v.kind + ": " + v.reason,
    null,
    v.idempotencyKey,
  );
  return {
    physical: f.physical / 100,
    reserved: f.reserved / 100,
    available: (f.physical - f.reserved) / 100,
  };
}
