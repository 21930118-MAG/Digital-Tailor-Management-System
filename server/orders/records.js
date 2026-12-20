import { randomUUID } from "node:crypto";
import { z } from "zod";
import { query } from "../db/pool.js";
import { check, code, positive, cents, requestKey } from "../common.js";
import { isClosed } from "../../src/utils/orderRules.js";

export async function event(ctx, action, note, changes = {}) {
  const { db, key, actor } = ctx;
  await query(
    db,
    `INSERT INTO order_events (order_id,recorded_by_account_id,event_type,note,from_status,to_status,prior_date,new_date)
    VALUES (?,?,?,?,?,?,?,?)`,
    [
      key,
      actor.id,
      action,
      note,
      code(changes.from),
      code(changes.to),
      changes.before ?? null,
      changes.after ?? null,
    ],
  );
}

export async function stage(ctx, status, note, action = "Status Updated") {
  const { db, key, order } = ctx;
  await query(
    db,
    "UPDATE orders SET status=?,collected_at=IF(?='collected',UTC_TIMESTAMP(3),NULL) WHERE order_id=?",
    [code(status), code(status), key],
  );
  await event(ctx, action, note, { from: order.status, to: status });
}

export const measurements = z.record(
  z.string().regex(/^[A-Za-z][A-Za-z -]{0,63}$/),
  z.union([z.literal(""), positive]),
);
export async function addMeasurements(ctx, values, revision, optional = false) {
  const entries = Object.entries(values).filter(([, v]) => v !== "");
  check(optional || entries.length, "Enter at least one measurement.");
  check(entries.length <= 50, "Too many measurements.");
  for (const [name, value] of entries)
    await query(
      ctx.db,
      `INSERT INTO measurements (measurement_id,order_id,recorded_by_account_id,measure_name,value_cm,revision_no)
      VALUES (?,?,?,?,?,?)`,
      [randomUUID(), ctx.key, ctx.actor.id, name, value, revision],
    );
}

export const receipt = z.object({
  method: z.enum(["Cash", "Card", "Bank Transfer"]),
  reference: z.string().trim().max(150).default(""),
});
export const paidCents = (order) =>
  order.payments.reduce(
    (total, p) => total + (p.kind === "Payment" ? 1 : -1) * cents(p.amount),
    0,
  );

export async function payment(ctx, input) {
  const { db, order, key, actor } = ctx;
  const p = receipt
    .extend({
      amount: positive,
      kind: z.enum(["Payment", "Refund"]),
      idempotencyKey: requestKey,
    })
    .parse(input);
  check(order.price !== null, "Agree a price before recording a payment.", 409);
  const net = paidCents(order);
  if (p.kind === "Refund")
    check(cents(p.amount) <= net, "Refund exceeds net receipts.", 409);
  else {
    check(!isClosed(order), "This order is closed.", 409);
    check(
      cents(p.amount) <= cents(order.price) - net,
      "Payment exceeds the outstanding balance.",
      409,
    );
  }
  await query(
    db,
    `INSERT INTO payments (payment_id,order_id,recorded_by_account_id,entry_type,amount,method,receipt_reference,request_key)
    VALUES (?,?,?,?,?,?,?,?)`,
    [
      randomUUID(),
      key,
      actor.id,
      code(p.kind),
      p.amount,
      code(p.method),
      p.reference,
      p.idempotencyKey,
    ],
  );
  await event(
    ctx,
    p.kind + " Recorded",
    p.method + " · USD " + p.amount.toFixed(2),
  );
}
