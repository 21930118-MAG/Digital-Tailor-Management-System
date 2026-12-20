import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  allowedTransitions,
  canSchedule,
  canApprove,
  isClosed,
} from "../../src/utils/orderRules.js";
import {
  check,
  code,
  id,
  positive,
  textField,
  optionalText,
  cents,
} from "../common.js";
import { one, query } from "../db/pool.js";
import { postLines } from "../inventory.js";
import { orderDetail } from "./read.js";
import {
  addMeasurements,
  measurements,
  paidCents,
  payment,
  event,
  stage,
} from "./records.js";

const shopClock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Beirut",
  dateStyle: "short",
  timeStyle: "short",
});
const now = () => shopClock.format(new Date());
const agreement = z.object({
  assignedTo: id,
  expectedDate: z.iso.date(),
  price: positive,
  reason: optionalText,
});

async function checkSlot(ctx, tailor, slot) {
  // The caller holds the tailor row while checking and assigning this slot.
  const collision = await one(
    ctx.db,
    `SELECT f.fitting_id FROM fittings f JOIN orders o ON f.order_id=o.order_id
    WHERE o.assigned_account_id=? AND o.order_id<>? AND f.outcome='scheduled' AND f.scheduled_at=? LIMIT 1`,
    [tailor, ctx.key, slot],
  );
  check(!collision, "This tailor already has a fitting at that time.", 409);
}

async function agree(ctx, input, revision) {
  const { db, key, order, actor } = ctx;
  const { assignedTo, price, expectedDate, reason } = agreement.parse(input);
  if (revision) {
    check(
      !isClosed(order) && order.expectedDate && order.type !== "Fabric Sale",
      "Approve an active service order before revising it.",
      409,
    );
    check(reason, "Enter the reason for this revision.");
    check(
      cents(price) >= paidCents(order),
      "Refund excess payments before reducing the price.",
      409,
    );
  } else
    check(
      canApprove(order),
      "This job is not ready for approval. Mailed garments must arrive first.",
      409,
    );
  check(
    expectedDate === order.expectedDate || expectedDate >= now().slice(0, 10),
    "Enter an expected date today or later.",
  );
  const tailor = await one(
    db,
    "SELECT account_id,name FROM user_accounts WHERE account_id=? AND role IN ('helper','senior') AND is_active=1 FOR UPDATE",
    [assignedTo],
  );
  check(tailor?.account_id === assignedTo, "Choose an active tailor.");
  const visit = order.fittings.find((f) => f.outcome === "Scheduled");
  if (visit) await checkSlot(ctx, assignedTo, visit.date + " " + visit.time);
  if (!revision) await postLines(db, actor, order.fabricLines, "reservation");
  const next = revision ? order.status : "Queued";
  await query(
    db,
    "UPDATE orders SET status=?,assigned_account_id=?,agreed_total=?,expected_completion_date=? WHERE order_id=?",
    [code(next), assignedTo, price, expectedDate, key],
  );
  const previous = revision
    ? `Previous agreement ${order.expectedDate}, USD ${order.price}, ${order.assignedName}. `
    : "";
  await event(
    ctx,
    revision ? "Agreement Revised" : "Request Approved",
    previous +
      `Agreed USD ${price}, expected ${expectedDate}, assigned to ${tailor.name}. ${reason}`.trim(),
    {
      before: order.expectedDate,
      after: expectedDate,
      ...(revision ? {} : { from: order.status, to: next }),
    },
  );
}

const remaining = (order) =>
  order.fabricLines.filter((line) => line.reserved && !line.consumed);
async function transition(ctx, input) {
  const { db, key, order, actor } = ctx;
  const { status, reason } = z
    .object({ status: textField(40), reason: optionalText })
    .parse(input);
  check(
    allowedTransitions(order, actor.role).includes(status),
    "This status change is not permitted.",
    409,
  );
  if (["On Hold", "Cancelled"].includes(status))
    check(reason, "Enter a reason.");
  if (status === "Cancelled") {
    await postLines(db, actor, remaining(order), "release");
    await query(
      db,
      `UPDATE fittings SET outcome='cancelled',recorded_at=UTC_TIMESTAMP(3),recorded_by_account_id=?
      WHERE order_id=? AND outcome='scheduled'`,
      [actor.id, key],
    );
  } else if (status === "Collected") {
    check(
      order.price !== null && paidCents(order) === cents(order.price),
      "Settle the outstanding balance before handover.",
      409,
    );
    await postLines(
      db,
      actor,
      remaining(order),
      order.type === "Fabric Sale" ? "sale" : "cut",
    );
  }
  await stage(ctx, status, reason || status);
}

async function schedule(ctx, input) {
  const { db, key, order, actor } = ctx;
  const { date, time, notes } = z
    .object({
      date: z.iso.date(),
      time: z.iso.time({ precision: -1 }),
      notes: optionalText,
    })
    .parse(input);
  const slot = date + " " + time;
  check(
    canSchedule(order) && order.assignedTo,
    "An active approved service order is required.",
    409,
  );
  check(slot > now(), "Choose a future appointment.");
  check(
    !order.fittings.some((f) => f.outcome === "Scheduled"),
    "Record the current visit before scheduling another fitting.",
    409,
  );
  const active = await one(
    db,
    "SELECT account_id FROM user_accounts WHERE account_id=? AND is_active=1 FOR UPDATE",
    [order.assignedTo],
  );
  check(active, "Choose an active tailor first.", 409);
  await checkSlot(ctx, order.assignedTo, slot);
  await query(
    db,
    `INSERT INTO fittings (fitting_id,order_id,recorded_by_account_id,scheduled_at,outcome,feedback)
    VALUES (?,?,?,?,'scheduled',?)`,
    [randomUUID(), key, actor.id, slot, notes],
  );
  await event(ctx, "Fitting Scheduled", slot);
}

async function outcome(ctx, input) {
  const { db, key, actor, order } = ctx;
  const f = z
    .object({
      fittingId: id,
      outcome: z.enum(["Approved", "Adjustments Required", "No Show"]),
      notes: optionalText,
    })
    .parse(input);
  check(
    order.status === "Ready For Fitting",
    "Set the job to Ready For Fitting first.",
    409,
  );
  const absent = f.outcome === "No Show";
  check(absent || f.notes, "Enter customer feedback.");
  const notes = f.notes || "Customer did not attend.";
  const result = await query(
    db,
    `UPDATE fittings SET outcome=?,feedback=?,recorded_by_account_id=?,recorded_at=UTC_TIMESTAMP(3),
    attended_at=IF(?,NULL,UTC_TIMESTAMP(3)) WHERE order_id=? AND fitting_id=? AND outcome='scheduled'`,
    [code(f.outcome), notes, actor.id, absent, key, f.fittingId],
  );
  check(result.affectedRows, "Choose a scheduled fitting.", 409);
  const detail = f.outcome + " · " + notes;
  if (f.outcome === "Adjustments Required")
    await stage(ctx, f.outcome, detail, "Fitting Feedback");
  else await event(ctx, "Fitting Feedback", detail);
}

const actions = new Map([
  ["approve", (ctx, input) => agree(ctx, input, false)],
  ["revise", (ctx, input) => agree(ctx, input, true)],
  ["transition", transition],
  ["fitting", schedule],
  ["fittingOutcome", outcome],
  [
    "note",
    async (ctx, input) => {
      check(!isClosed(ctx.order), "This order is closed.", 409);
      await event(ctx, "Work Note", textField().parse(input.note));
    },
  ],
  [
    "measurements",
    async (ctx, input) => {
      const o = ctx.order;
      check(
        !isClosed(o) && o.type !== "Fabric Sale",
        "Measurements require an open service order.",
        409,
      );
      await addMeasurements(
        ctx,
        measurements.parse(input.values),
        (o.measurements.at(-1)?.revisionNo ?? 0) + 1,
      );
      await event(
        ctx,
        "Measurements Recorded",
        "New order-specific revision in centimetres.",
      );
    },
  ],
  [
    "consume",
    async (ctx) => {
      const lines = remaining(ctx.order);
      check(
        ["In Progress", "Adjustments Required"].includes(ctx.order.status) &&
          lines.length,
        "There is no reserved fabric to cut for this active job.",
        409,
      );
      await postLines(ctx.db, ctx.actor, lines, "cut");
      await event(
        ctx,
        "Fabric Consumed",
        "Reserved fabric was cut for this order.",
      );
    },
  ],
  [
    "revoke",
    async (ctx) => {
      const result = await query(
        ctx.db,
        "UPDATE tracking_links SET revoked_at=UTC_TIMESTAMP(3) WHERE order_id=? AND revoked_at IS NULL",
        [ctx.key],
      );
      check(result.affectedRows, "No active tracking link.", 409);
      await event(ctx, "Tracking Revoked", "Private tracking disabled.");
    },
  ],
]);

export async function mutate(db, actor, ref, action, input, secret) {
  check(input.orderId === ref, "Order references must agree.");
  const handler = action === null ? payment : actions.get(action);
  check(handler, "Unknown order action.", 404);
  if ([null, "approve", "revise", "revoke"].includes(action))
    check(actor.role === "senior", "Senior access required.", 403);
  const row = await one(
    db,
    "SELECT order_id FROM orders WHERE order_reference=? FOR UPDATE",
    [ref],
  );
  check(row, "Order not found.", 404);
  const order = await orderDetail(db, actor, ref);
  await handler({ db, actor, order, key: row.order_id }, input);
  return orderDetail(db, actor, ref, secret);
}
