import { one, query } from "../db/pool.js";
import { check, label, timestamp } from "../common.js";
import { tokenFor, tokenHash } from "../security.js";
import { fabrics } from "../inventory.js";
import { z } from "zod";
import { pageSize, phoneDigits } from "../../src/utils/customerSearch.js";

const selectOrders = `SELECT o.order_id AS dbId,o.order_reference AS id,o.created_by_account_id AS createdBy,
  o.assigned_account_id AS assignedTo,o.customer_id AS customerId,o.design_id AS designId,
  o.order_type,o.channel,o.status,o.garment,o.intake_method AS intakeMethod,o.notes AS instructions,
  o.expected_completion_date AS expectedDate,o.agreed_total,o.currency_code AS currencyCode,
  o.created_at,o.collected_at,c.name AS customerName,a.name AS assignedName
  FROM orders o JOIN customers c ON c.customer_id=o.customer_id
  LEFT JOIN user_accounts a ON a.account_id=o.assigned_account_id`;

// Filter the parent rows before loading any associated records. A helper
// loses access to a former intake as soon as another tailor takes it.
function orderScope(actor) {
  const conditions = [];
  const params = [];
  if (actor.role === "customer") {
    conditions.push("o.customer_id=?");
    params.push(actor.customerId);
  } else if (actor.role === "helper") {
    conditions.push(`(o.assigned_account_id=? OR (o.assigned_account_id IS NULL AND
      o.created_by_account_id=? AND o.status IN ('draft','awaiting_garment','garment_received')))`);
    params.push(actor.id, actor.id);
  } else check(actor.role === "senior", "Access denied.", 403);
  return { conditions, params };
}
export async function ordersFor(db, actor, reference = null, secret = null) {
  const { conditions, params } = orderScope(actor);
  if (reference) {
    conditions.push("o.order_reference=?");
    params.push(reference);
  }
  const rows = await query(
    db,
    selectOrders +
      (conditions.length ? " WHERE " + conditions.join(" AND ") : "") +
      " ORDER BY o.order_id DESC",
    params,
  );
  if (!rows.length) return [];
  const orders = new Map();
  for (const {
    dbId,
    order_type,
    channel,
    status,
    agreed_total,
    created_at,
    collected_at,
    ...o
  } of rows) {
    orders.set(dbId, {
      ...o,
      type: label(order_type),
      source: label(channel),
      status: label(status),
      price: agreed_total === null ? null : Number(agreed_total),
      createdAt: timestamp(created_at),
      collectedAt: timestamp(collected_at),
      fabricLines: [],
      measurements: [],
      fittings: [],
      payments: [],
      history: [],
    });
  }
  const keys = [...orders.keys()];
  const inList = "(" + keys.map(() => "?").join(",") + ")";
  const related = (sql) => query(db, sql, keys);

  for (const l of await related(`SELECT l.order_id,l.line_id,l.fabric_id,l.quantity_m,l.unit_price_per_m,
    COALESCE(SUM(s.reserved_delta_m),0) AS reserved,COALESCE(SUM(s.on_hand_delta_m),0) AS physical
    FROM order_fabric_lines l LEFT JOIN stock_movements s ON s.line_id=l.line_id
    WHERE l.order_id IN ${inList} GROUP BY l.line_id,l.order_id,l.fabric_id,l.quantity_m,l.unit_price_per_m`)) {
    orders.get(l.order_id).fabricLines.push({
      id: l.line_id,
      fabricId: l.fabric_id,
      quantity: Number(l.quantity_m),
      pricePerMetre:
        l.unit_price_per_m === null ? null : Number(l.unit_price_per_m),
      reserved: Number(l.reserved) > 0,
      consumed: Number(l.physical) < 0,
    });
  }
  for (const m of await related(
    `SELECT * FROM measurements WHERE order_id IN ${inList} ORDER BY revision_no,measure_name`,
  )) {
    const revisions = orders.get(m.order_id).measurements;
    if (revisions.at(-1)?.revisionNo !== m.revision_no)
      revisions.push({
        id: m.measurement_id,
        revisionNo: m.revision_no,
        time: timestamp(m.recorded_at),
        actorId: m.recorded_by_account_id,
        values: {},
      });
    revisions.at(-1).values[m.measure_name] = Number(m.value_cm);
  }
  for (const f of await related(
    `SELECT * FROM fittings WHERE order_id IN ${inList} ORDER BY scheduled_at,fitting_id`,
  )) {
    orders.get(f.order_id).fittings.push({
      id: f.fitting_id,
      date: f.scheduled_at?.slice(0, 10),
      time: f.scheduled_at?.slice(11, 16),
      actorId: f.recorded_by_account_id,
      attendedAt: timestamp(f.attended_at),
      recordedAt: timestamp(f.recorded_at),
      outcome: label(f.outcome),
      notes: f.feedback,
    });
  }
  for (const p of await related(
    `SELECT * FROM payments WHERE order_id IN ${inList} ORDER BY paid_at,payment_id`,
  )) {
    orders.get(p.order_id).payments.push({
      id: p.payment_id,
      amount: Number(p.amount),
      time: timestamp(p.paid_at),
      kind: label(p.entry_type),
      method: label(p.method),
      reference: p.receipt_reference,
      actorId: p.recorded_by_account_id,
    });
  }
  for (const h of await related(
    `SELECT * FROM order_events WHERE order_id IN ${inList} ORDER BY event_id`,
  )) {
    const event = {
      id: String(h.event_id),
      action: h.event_type,
      time: timestamp(h.occurred_at),
      fromStatus: label(h.from_status),
      toStatus: label(h.to_status),
      priorDate: h.prior_date,
      newDate: h.new_date,
    };
    if (actor.role === "customer") {
      if (h.event_type === "Work Note") continue;
      event.note = h.new_date || event.toStatus || "";
    } else
      Object.assign(event, { actorId: h.recorded_by_account_id, note: h.note });
    orders.get(h.order_id).history.push(event);
  }
  if (reference && secret) {
    const o = orders.get(keys[0]);
    const link = await one(
      db,
      `SELECT *, expires_at<=UTC_TIMESTAMP(3) AS expired FROM tracking_links WHERE order_id=? ORDER BY issued_at DESC LIMIT 1`,
      keys,
    );
    o.trackingRevoked = true;
    if (link) {
      const token = tokenFor(secret, link.tracking_link_id);
      o.trackingExpires = link.expires_at.slice(0, 10);
      o.trackingRevoked =
        Boolean(link.revoked_at) ||
        Number(link.expired) === 1 ||
        !tokenHash(token).equals(link.token_hash);
      if (!o.trackingRevoked) o.trackingToken = token;
    }
    o.customer = await one(
      db,
      "SELECT name,email,phone FROM customers WHERE customer_id=?",
      [o.customerId],
    );
    const people = await query(
      db,
      "SELECT account_id AS id,name,is_active AS active FROM user_accounts WHERE role IN ('senior','helper') ORDER BY name",
    );
    const recorded = new Set([
      o.assignedTo,
      ...[...o.measurements, ...o.payments].map((r) => r.actorId),
    ]);
    o.staff = people
      .filter((a) => actor.role !== "customer" || recorded.has(a.id))
      .map((a) => ({ ...a, active: Boolean(a.active) }));
    o.fabrics = (await fabrics(db, { archived: true }))
      .filter((f) => o.fabricLines.some((l) => l.fabricId === f.id))
      .map((f) => (actor.role === "customer" ? { id: f.id, name: f.name } : f));
    if (o.designId)
      o.design = await one(
        db,
        "SELECT design_id AS id,name FROM designs WHERE design_id=?",
        [o.designId],
      );
  }
  return [...orders.values()];
}

export async function orderDetail(db, actor, ref, secret) {
  const [order] = await ordersFor(db, actor, ref, secret);
  if (!order) {
    const exists = await one(
      db,
      "SELECT order_id FROM orders WHERE order_reference=?",
      [ref],
    );
    check(
      !exists,
      "Access denied. This order belongs to another customer or tailor.",
      403,
    );
    check(false, "Order not found.", 404);
  }
  return order;
}

export async function findCustomers(db, input) {
  const { q, page } = z
    .object({
      q: z.string().trim().min(1).max(254),
      page: z.coerce.number().int().min(0).max(1000000).default(0),
    })
    .parse(input);
  const digits = phoneDigits(q);
  const rows = await query(
    db,
    `SELECT customer_id AS id,name,email,phone FROM customers
    WHERE LOCATE(?,name)>0 OR LOCATE(?,email)>0
      OR (?<>'' AND LOCATE(?,REGEXP_REPLACE(phone,'[^0-9]',''))>0)
    ORDER BY name,customer_id LIMIT ${pageSize + 1} OFFSET ${page * pageSize}`,
    [q, q, digits, digits],
  );
  return { items: rows.slice(0, pageSize), more: rows.length > pageSize };
}
export async function priorMeasurements(db, actor, customerId) {
  const { conditions, params } = orderScope(actor);
  conditions.push("o.customer_id=?");
  params.push(customerId);
  const rows = await query(
    db,
    `SELECT o.order_reference AS id,o.garment,m.measure_name,m.value_cm
    FROM orders o JOIN measurements m ON m.order_id=o.order_id
    WHERE ${conditions.join(" AND ")} AND m.revision_no=(
      SELECT MAX(prev.revision_no) FROM measurements prev WHERE prev.order_id=o.order_id)
    ORDER BY o.order_id DESC`,
    params,
  );
  const history = new Map();
  for (const { id, garment, measure_name, value_cm } of rows) {
    if (!history.has(id)) history.set(id, { id, garment, values: {} });
    history.get(id).values[measure_name] = Number(value_cm);
  }
  return [...history.values()];
}
export async function directory(db, actor) {
  const customers = await query(
    db,
    "SELECT customer_id AS id,name,phone,email,notes,created_at FROM customers ORDER BY name",
  );
  const orders = await ordersFor(db, actor);
  return customers.map(({ created_at, ...c }) => ({
    ...c,
    createdAt: timestamp(created_at),
    orders: orders.filter((o) => o.customerId === c.id),
  }));
}
export async function reports(db, actor) {
  const orders = await ordersFor(db, actor);
  return {
    orders,
    receipts: orders.flatMap((o) =>
      o.payments.map((p) => ({ ...p, orderId: o.id })),
    ),
    fabrics: await fabrics(db),
  };
}

// Public tracking uses its own limited projections. Never serialize order detail here.
export async function tracking(db, token) {
  const o = await one(
    db,
    `SELECT o.order_id,o.order_reference,o.order_type,o.status,o.expected_completion_date,
    (t.revoked_at IS NULL AND t.expires_at>UTC_TIMESTAMP(3)) AS valid
    FROM tracking_links t JOIN orders o ON o.order_id=t.order_id
    WHERE t.token_hash=?`,
    [tokenHash(token)],
  );
  check(
    o,
    "This tracking link is unavailable. Check your code or contact the studio.",
    404,
  );
  check(
    Number(o.valid) === 1,
    "This tracking link has expired or been revoked. Please contact the studio.",
    410,
  );
  const history = await query(
    db,
    `SELECT occurred_at,event_type,to_status FROM order_events WHERE order_id=?
    AND event_type IN ('Status Updated','Order Created','Request Approved','Fitting Feedback','Agreement Revised') ORDER BY event_id`,
    [o.order_id],
  );
  const visits = await query(
    db,
    "SELECT scheduled_at,outcome FROM fittings WHERE order_id=? ORDER BY scheduled_at",
    [o.order_id],
  );
  return {
    id: o.order_reference,
    type: label(o.order_type),
    status: label(o.status),
    expectedDate: o.expected_completion_date,
    history: history.map((e) => ({
      time: timestamp(e.occurred_at),
      action: label(e.to_status) || e.event_type,
    })),
    fittings: visits.map((f) => ({
      date: f.scheduled_at?.slice(0, 10),
      time: f.scheduled_at?.slice(11, 16),
      outcome: label(f.outcome),
    })),
  };
}
