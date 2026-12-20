import { randomUUID } from "node:crypto";
import { z } from "zod";
import { TYPES } from "../../src/utils/orderRules.js";
import { fabricTotal } from "../../src/utils/formatters.js";
import {
  check,
  code,
  id,
  positive,
  requestKey,
  optionalText,
} from "../common.js";
import { query, one } from "../db/pool.js";
import { issueLink } from "../security.js";
import { contact, addContact } from "../accounts.js";
import { lockFabrics, postLines } from "../inventory.js";
import { orderDetail } from "./read.js";
import {
  measurements,
  addMeasurements,
  payment,
  receipt,
  stage,
  event,
} from "./records.js";

const line = z.object({
  fabricId: id,
  quantity: positive,
  pricePerMetre: positive.optional(),
});
const request = z.object({
  type: z.enum(TYPES),
  customerId: id.or(z.literal("")).optional(),
  newCustomer: contact.optional(),
  garment: z.string().trim().max(255).optional(),
  instructions: optionalText,
  intakeMethod: z.enum(["Mail", "Shop Drop-Off"]).optional(),
  designId: id.or(z.literal("")).optional(),
  fabricLines: z.array(line).max(100).default([]),
  measurements: measurements.default({}),
  idempotencyKey: requestKey,
  handover: receipt.optional(),
});

export async function newOrder(db, input, actor, secret) {
  const data = request.parse(input);
  const web = actor.role === "customer";
  const sale = data.type === "Fabric Sale";
  const mail = data.intakeMethod === "Mail";
  check(
    !mail || data.type === "Repair Or Alteration",
    "Mail intake is for repairs or alterations.",
  );
  check(
    !sale || actor.role !== "helper",
    "Only a senior can record a counter sale.",
    403,
  );
  check(
    !data.handover || (sale && actor.role === "senior"),
    "Only a senior can hand over a counter sale.",
    403,
  );
  if (!sale) {
    check(
      data.garment && data.instructions,
      "Enter a garment and instructions.",
    );
  } else check(data.fabricLines.length, "Add fabric before checkout.");
  if (data.designId)
    check(
      data.type === "Custom Tailoring" &&
        (await one(
          db,
          "SELECT design_id FROM designs WHERE design_id=? AND is_active=1 AND archived=0 FOR SHARE",
          [data.designId],
        )),
      "Choose a published tailoring design.",
    );
  let customerId = web ? actor.customerId : data.customerId;
  if (!web && data.newCustomer)
    customerId = (await addContact(db, data.newCustomer)).id;
  check(
    customerId &&
      (await one(db, "SELECT customer_id FROM customers WHERE customer_id=?", [
        customerId,
      ])),
    "Choose or create a customer.",
  );

  const stock = await lockFabrics(db, data.fabricLines);
  const lines = data.fabricLines.map((item) => {
    const f = stock.get(item.fabricId);
    check(f.active, "This fabric is unavailable.", 409);
    check(
      item.pricePerMetre === undefined || item.pricePerMetre === f.price,
      "The fabric price changed. Remove the item and add it again at the current price.",
      409,
    );
    return { ...item, id: randomUUID(), pricePerMetre: f.price };
  });
  const price = sale ? positive.parse(fabricTotal(lines)) : null;
  const status = mail
    ? "Awaiting Garment"
    : sale
      ? "Ready For Collection"
      : actor.role === "helper"
        ? "Draft"
        : "Submitted";
  const result = await query(
    db,
    `INSERT INTO orders (order_reference,customer_id,created_by_account_id,assigned_account_id,
    order_type,channel,status,agreed_total,design_id,garment,intake_method,notes,request_key)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      randomUUID(),
      customerId,
      actor.id,
      actor.role === "helper" ? actor.id : null,
      code(data.type),
      web ? "web" : "in_store",
      code(status),
      price,
      data.designId || null,
      sale ? "Fabric Collection" : data.garment,
      sale ? "Shop Collection" : data.intakeMethod || "Shop Drop-Off",
      data.instructions || "Fabric purchase for shop collection.",
      data.idempotencyKey,
    ],
  );
  const key = result.insertId;
  const ref = "AT-" + key;
  const ctx = { db, actor, key, order: { status, price, payments: [] } };
  await query(db, "UPDATE orders SET order_reference=? WHERE order_id=?", [
    ref,
    key,
  ]);
  for (const l of lines)
    await query(
      db,
      `INSERT INTO order_fabric_lines (line_id,order_id,fabric_id,quantity_m,unit_price_per_m)
    VALUES (?,?,?,?,?)`,
      [l.id, key, l.fabricId, l.quantity, l.pricePerMetre],
    );
  await event(ctx, "Order Created", web ? "Web request" : "In Store request", {
    to: status,
  });
  await issueLink(db, key, secret);
  if (!sale) await addMeasurements(ctx, data.measurements, 1, true);
  else await postLines(db, actor, lines, "reservation", stock);
  if (data.handover) {
    await payment(ctx, {
      ...data.handover,
      amount: price,
      kind: "Payment",
      idempotencyKey: data.idempotencyKey,
    });
    await postLines(db, actor, lines, "sale", stock);
    await stage(ctx, "Collected", "Counter sale handed over.");
  }
  return orderDetail(db, actor, ref, secret);
}
