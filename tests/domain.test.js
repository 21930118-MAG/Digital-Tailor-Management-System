import test from "node:test";
import { demoLogins } from "../src/mocks/demoAccounts.js";
import assert from "node:assert/strict";
import { mockActions as service } from "../src/services/mockActions.js";
import { createSeedData } from "../src/mocks/seedData.js";
import { writeStore, readStore, SESSION_KEY } from "../src/mocks/mockStore.js";
import { stockFor } from "../src/utils/inventoryCalculations.js";
import {
  balance,
  today,
  netPaid,
  fabricTotal,
} from "../src/utils/formatters.js";
import { reportSummary } from "../src/utils/reportSummary.js";
const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => storage.get(k) || null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
};
function reset(role = "senior") {
  storage.clear();
  writeStore(createSeedData());
  service.login({ email: demoLogins[role].email, password: "Tailor123!" });
}
test("older saved demos receive staff logins and opening stock once without resetting orders", () => {
  reset();
  const data = readStore();
  data.version = 2;
  data.fabrics = data.fabrics.slice(0, 4);
  data.movements = data.movements.filter((m) =>
    data.fabrics.some((f) => f.id === m.fabricId),
  );
  data.accounts[1].email = "helper@thegoodfit.demo";
  data.accounts[2].email = "senior@thegoodfit.demo";
  data.accounts[2].password = "PreviousPassword";
  writeStore(data);
  const upgraded = readStore();
  assert.deepEqual(upgraded.orders, data.orders);
  assert.equal(
    service.login({
      email: "mahmoud.ag@thegoodfit.demo",
      password: "PreviousPassword",
    }).name,
    "Mahmoud A.G.",
  );
  assert.equal(
    service.login({
      email: "sulaiman.hawwa@thegoodfit.demo",
      password: "Tailor123!",
    }).name,
    "Sulaiman Hawwa",
  );
  assert.equal(service.catalog().fabrics.length, 7);
  assert.equal(readStore().movements.length, data.movements.length + 3);
});
const approved = () => {
  const order = service.createOrder({
    type: "Repair Or Alteration",
    customerId: "c2",
    instructions: "Shorten trousers",
    garment: "Trousers",
    fabricLines: [{ fabricId: "f1", quantity: 3 }],
  });
  service.approve({
    orderId: order.id,
    price: 90,
    expectedDate: today(),
    assignedTo: "a2",
  });
  return order.id;
};
const switchRole = (role) =>
  service.login({ email: demoLogins[role].email, password: "Tailor123!" });
test("each demo role can edit its own details and password without changing privileges", () => {
  for (const role of ["customer", "helper", "senior"]) {
    reset(role);
    const old = service.session();
    const input = {
      name: "Updated Name",
      phone: "70000000",
      email: "updated@thegoodfit.demo",
    };
    assert.throws(() =>
      service.profile({ ...input, currentPassword: "incorrect" }),
    );
    assert.equal(service.session().email, old.email);
    const saved = service.profile({
      ...input,
      currentPassword: "Tailor123!",
      role: "senior",
    });
    assert.equal(saved.role, role);
    assert.equal(saved.id, old.id);
    assert.equal(saved.phone, input.phone);
    if (role === "customer")
      assert.equal(readStore().customers[0].name, input.name);
    service.password({
      currentPassword: "Tailor123!",
      newPassword: "NewPass123!",
    });
    service.logout();
    assert.throws(() =>
      service.login({ email: input.email, password: "Tailor123!" }),
    );
    assert.equal(
      service.login({ email: input.email, password: "NewPass123!" }).id,
      old.id,
    );
  }
});
test("Helper mail intake requires receipt and reassignment ends creator access", () => {
  reset("helper");
  const order = service.createOrder({
    type: "Repair Or Alteration",
    customerId: "c2",
    intakeMethod: "Mail",
    garment: "Jacket",
    instructions: "Mend cuff",
  });
  const orderId = order.id;
  assert.equal(order.status, "Awaiting Garment");
  const approval = {
    orderId,
    price: 30,
    expectedDate: today(),
    assignedTo: "a3",
  };
  switchRole("senior");
  assert.throws(() => service.approve(approval), /arrive/);
  switchRole("helper");
  service.transition({ orderId, status: "Garment Received" });
  switchRole("senior");
  service.approve(approval);
  switchRole("helper");
  assert.throws(() => service.order(orderId), /denied/);
  assert.throws(
    () => service.transition({ orderId, status: "In Progress" }),
    /denied/,
  );
  assert.ok(
    !service
      .customers()
      .flatMap((c) => c.orders)
      .some((o) => o.id === orderId),
  );
});
test("Only a senior can hold, resume the actual previous stage, and cancel with reasons", () => {
  reset("helper");
  const orderId = "AT-1001";
  const hold = {
    orderId,
    status: "On Hold",
    reason: "Waiting for private instructions",
  };
  assert.throws(() => service.transition(hold), /permitted/);
  switchRole("senior");
  assert.throws(() => service.transition({ ...hold, reason: " " }), /Reason/);
  service.transition(hold);
  assert.throws(
    () => service.transition({ orderId, status: "Queued" }),
    /permitted/,
  );
  switchRole("helper");
  assert.throws(
    () => service.transition({ orderId, status: "In Progress" }),
    /permitted/,
  );
  switchRole("customer");
  assert.doesNotMatch(
    JSON.stringify(service.order(orderId)),
    /private instructions/,
  );
  switchRole("senior");
  service.transition({ orderId, status: "In Progress" });
  assert.throws(
    () => service.transition({ orderId, status: "Cancelled" }),
    /Reason/,
  );
  const closed = service.transition({
    orderId,
    status: "Cancelled",
    reason: "Customer requested cancellation",
  });
  assert.equal(closed.history.at(-1).fromStatus, "In Progress");
  assert.equal(closed.history.at(-1).toStatus, "Cancelled");
  assert.throws(
    () => service.measurements({ orderId, values: { Chest: 89 } }),
    /open/,
  );
  assert.throws(() => service.note({ orderId, note: "test" }), /closed/);
  assert.throws(
    () =>
      service.payment({
        orderId,
        kind: "Payment",
        amount: 10,
        method: "Cash",
        idempotencyKey: "closed",
      }),
    /active/,
  );
  service.payment({
    orderId,
    kind: "Refund",
    amount: 60,
    method: "Cash",
    idempotencyKey: "refund",
  });
  assert.equal(netPaid(service.order(orderId).payments), 0);
});
test("No-show leaves fitting open, and release needs the latest customer's approval", () => {
  reset();
  const orderId = "AT-1003";
  const change = (status) => service.transition({ orderId, status });
  change("In Progress");
  change("Ready For Fitting");
  const missed = service.fittingOutcome({
    orderId,
    fittingId: "fit2",
    outcome: "No Show",
  });
  assert.equal(missed.status, "Ready For Fitting");
  assert.equal(missed.fittings.at(-1).attendedAt, null);
  assert.throws(() => change("Ready For Collection"), /permitted/);
  const next = service
    .fitting({ orderId, date: "2099-01-03", time: "12:30" })
    .fittings.at(-1);
  service.fittingOutcome({
    orderId,
    fittingId: next.id,
    outcome: "Adjustments Required",
    notes: "Shorten sleeve",
  });
  assert.equal(service.order(orderId).status, "Adjustments Required");
  assert.throws(() => change("Ready For Collection"), /permitted/);
});
test("Manual agreement events retain both dates and reject nonexistent calendar days", () => {
  reset();
  const input = {
    orderId: "AT-1001",
    price: 180,
    assignedTo: "a2",
    reason: "Approved by customer",
  };
  const prior = service.order(input.orderId).expectedDate;
  assert.throws(
    () => service.revise({ ...input, expectedDate: "2099-02-31" }),
    /date/,
  );
  const event = service
    .revise({ ...input, expectedDate: "2099-03-01" })
    .history.at(-1);
  assert.equal(event.priorDate, prior);
  assert.equal(event.newDate, "2099-03-01");
});
test("Phone-only and email-only contacts work and invalid forms leave the store intact", () => {
  reset();
  assert.equal(
    service.createCustomer({ name: "Test", phone: "70012345" }).email,
    "",
  );
  assert.equal(
    service.createCustomer({ name: "Test Two", email: "demo@example.com" })
      .phone,
    "",
  );
  assert.throws(() => service.createCustomer({ name: "No Contact" }), /email/);
  const before = readStore();
  const order = {
    type: "Custom Tailoring",
    instructions: "Test",
    customerId: "c1",
  };
  assert.throws(() => service.createOrder(order), /Garment/);
  assert.throws(
    () =>
      service.createOrder({
        ...order,
        garment: "Dress",
        designId: "not-published",
      }),
    /published/,
  );
  assert.deepEqual(readStore(), before);
});
test("Counter handover is atomic and settles fabric stock and payment once", () => {
  reset();
  const sale = {
    type: "Fabric Sale",
    customerId: "c1",
    idempotencyKey: "counter",
    fabricLines: [{ fabricId: "f1", quantity: 2.5 }],
    handover: { method: "Cash", reference: "S-12" },
  };
  const before = readStore();
  assert.throws(
    () => service.createOrder({ ...sale, handover: { method: "Other" } }),
    /method/,
  );
  assert.deepEqual(before, readStore());
  const order = service.createOrder(sale);
  assert.equal(order.status, "Collected");
  assert.equal(balance(order), 0);
  assert.equal(order.payments[0].amount, 60);
  assert.ok(order.collectedAt);
  assert.throws(() => service.createOrder(sale), /already/);
  assert.deepEqual(stockFor(readStore().movements, "f1"), {
    physical: 21.5,
    reserved: 2.5,
    available: 19,
  });
  assert.ok(
    readStore()
      .movements.filter((m) => m.orderId === order.id)
      .every((m) => m.lineId === order.fabricLines[0].id),
  );
  switchRole("customer");
  assert.throws(
    () => service.createOrder({ ...sale, idempotencyKey: "bad" }),
    /denied/,
  );
});
test("Ten-metre stock example, checkout replay, precision and movement identity", () => {
  reset();
  const f = service.createFabric({
    name: "Blue Twill",
    material: "Cotton",
    color: "Blue",
    description: "Studio cloth",
    price: 12,
    threshold: 3,
  });
  const stock = {
    fabricId: f.id,
    physicalChange: 10,
    kind: "Opening Stock",
    reason: "Stocktake",
    idempotencyKey: "stock",
  };
  service.stock(stock);
  assert.throws(() => service.stock(stock), /already/);
  switchRole("customer");
  const order = {
    type: "Fabric Sale",
    fabricLines: [{ fabricId: f.id, quantity: 3 }],
    idempotencyKey: "checkout",
  };
  for (const quantity of [-1, 0, "", 0.001, 11])
    assert.throws(() =>
      service.createOrder({
        ...order,
        fabricLines: [{ fabricId: f.id, quantity }],
      }),
    );
  const sale = service.createOrder(order);
  assert.throws(() => service.createOrder(order), /already/);
  assert.deepEqual(stockFor(readStore().movements, f.id), {
    physical: 10,
    reserved: 3,
    available: 7,
  });
  switchRole("senior");
  service.payment({
    orderId: sale.id,
    amount: 36,
    kind: "Payment",
    method: "Cash",
    idempotencyKey: "cash",
  });
  service.transition({ orderId: sale.id, status: "Collected" });
  assert.deepEqual(stockFor(readStore().movements, f.id), {
    physical: 7,
    reserved: 0,
    available: 7,
  });
  assert.equal(fabricTotal([{ quantity: 1.15, pricePerMetre: 10.1 }]), 11.62);
});
test("Archived fabric stays linked to old orders and cannot be sold again", () => {
  reset();
  service.fabricSettings({
    fabricId: "f1",
    price: 22,
    threshold: 4,
    archived: true,
  });
  assert.ok(!service.catalog().fabrics.some((f) => f.id === "f1"));
  assert.equal(service.order("AT-1007").fabricLines[0].pricePerMetre, 24);
  assert.throws(
    () =>
      service.createOrder({
        type: "Fabric Sale",
        customerId: "c1",
        fabricLines: [{ fabricId: "f1", quantity: 1 }],
      }),
    /unavailable/,
  );
});
test("Reports use payment dates for net receipts, filter jobs, and omit cancelled balances", () => {
  reset();
  const options = {
    type: "Repair Or Alteration",
    source: "In Store",
    status: "Ready For Collection",
  };
  const summary = reportSummary(service.reports(), options);
  assert.equal(summary.received, 10);
  assert.equal(summary.outstanding, 25);
  assert.equal(summary.pickups.length, 1);
  const daily = reportSummary(service.reports(), {
    ...options,
    from: today(),
    to: today(),
  });
  assert.equal(daily.orders.length, 0);
  assert.equal(daily.received, 10);
  service.transition({
    orderId: "AT-1004",
    status: "Cancelled",
    reason: "Changed plans",
  });
  const cancelled = reportSummary(service.reports(), { status: "Cancelled" });
  assert.equal(cancelled.outstanding, 0);
  assert.equal(cancelled.received, 10);
  assert.equal(cancelled.low[0].id, "f3");
});
test("Staff administration preserves customer accounts, records changes and flags open orders", () => {
  reset();
  assert.throws(
    () => service.saveStaff({ id: "a1", role: "senior", active: true }),
    /staff/,
  );
  service.saveStaff({ id: "a2", role: "helper", active: false });
  const member = service.staff().find((a) => a.id === "a2");
  assert.ok(member.openOrders.includes("AT-1001"));
  assert.equal(member.accessHistory.at(-1).actorId, "a3");
  assert.throws(() => switchRole("helper"), /inactive/);
});
test("Ledger reserves, consumes once, and collection does not deduct twice", () => {
  reset();
  const oid = approved();
  assert.deepEqual(stockFor(readStore().movements, "f1"), {
    physical: 24,
    reserved: 5.5,
    available: 18.5,
  });
  service.transition({ orderId: oid, status: "In Progress" });
  service.consume({ orderId: oid });
  assert.deepEqual(stockFor(readStore().movements, "f1"), {
    physical: 21,
    reserved: 2.5,
    available: 18.5,
  });
  assert.throws(() => service.consume({ orderId: oid }));
  service.transition({ orderId: oid, status: "Ready For Collection" });
  service.payment({
    orderId: oid,
    amount: 90,
    method: "Cash",
    kind: "Payment",
    idempotencyKey: "pay1",
  });
  service.transition({ orderId: oid, status: "Collected" });
  assert.equal(stockFor(readStore().movements, "f1").physical, 21);
});
test("Upgrading earlier demo data preserves tracking, stock, refunds and measurement history", () => {
  reset();
  const legacy = readStore();
  legacy.version = 1;
  const order = legacy.orders[0];
  const previousLink = order.trackingToken;
  const previousStock = stockFor(legacy.movements, "f2");
  delete order.fabricLines[0].id;
  delete order.measurements[0].revisionNo;
  for (const row of legacy.orders.flatMap((o) => o.payments)) {
    if (row.kind === "Refund") row.amount = -row.amount;
    delete row.kind;
  }
  order.history.push(
    { action: "Status Updated", note: "In Progress" },
    { action: "Status Updated", note: "On Hold" },
  );
  order.status = "On Hold";
  writeStore(legacy);
  const updated = readStore();
  assert.equal(updated.version, 3);
  assert.deepEqual(updated, readStore());
  assert.equal(netPaid(updated.orders[3].payments), 10);
  assert.equal(updated.orders[3].payments.at(-1).kind, "Refund");
  assert.equal(service.tracking(previousLink).id, order.id);
  assert.deepEqual(stockFor(updated.movements, "f2"), previousStock);
  assert.equal(
    updated.movements.find((m) => m.orderId === order.id).lineId,
    updated.orders[0].fabricLines[0].id,
  );
  assert.deepEqual(
    updated.orders[0].measurements[0].values,
    order.measurements[0].values,
  );
  service.transition({ orderId: order.id, status: "In Progress" });
});
test("Cancellation releases unused reservation and retains consumed stock", () => {
  reset();
  const oid = approved();
  service.transition({
    orderId: oid,
    status: "Cancelled",
    reason: "Change of plans",
  });
  assert.equal(stockFor(readStore().movements, "f1").reserved, 2.5);
  assert.equal(stockFor(readStore().movements, "f1").physical, 24);
  const second = approved();
  service.transition({ orderId: second, status: "In Progress" });
  service.consume({ orderId: second });
  service.transition({
    orderId: second,
    status: "Cancelled",
    reason: "Customer request",
  });
  assert.equal(stockFor(readStore().movements, "f1").physical, 21);
  assert.equal(stockFor(readStore().movements, "f1").reserved, 2.5);
});
test("Overcommit rolls the entire transaction back", () => {
  reset();
  const before = JSON.stringify(readStore());
  assert.throws(() =>
    service.createOrder({
      type: "Fabric Sale",
      customerId: "c2",
      fabricLines: [
        { fabricId: "f1", quantity: 1 },
        { fabricId: "f3", quantity: 99 },
      ],
    }),
  );
  assert.equal(JSON.stringify(readStore()), before);
});
test("Helpers cannot call senior actions or inspect unauthorized jobs", () => {
  reset("helper");
  for (const action of [
    () => service.approve({ orderId: "AT-1001" }),
    () => service.revise({ orderId: "AT-1001" }),
    () => service.payment({ orderId: "AT-1001" }),
    () => service.inventory(),
    () => service.stock({}),
    () => service.staff(),
    () => service.saveStaff({}),
    () => service.saveDesign({}),
    () => service.revoke({ orderId: "AT-1001" }),
    () => service.reset(),
    () =>
      service.transition({
        orderId: "AT-1001",
        status: "Ready For Collection",
      }),
  ])
    assert.throws(action, /denied|permitted/i);
});
test("Customers can only inspect their own orders", () => {
  reset("customer");
  assert.equal(service.order("AT-1001").customerId, "c1");
  assert.throws(() => service.order("AT-1003"), /denied/i);
  assert.ok(service.orders().every((o) => o.customerId === "c1"));
  assert.throws(
    () => service.note({ orderId: "AT-1001", note: "No" }),
    /denied/i,
  );
});
test("Contact-only intake, senior manual approval, helper update, public redaction", () => {
  reset("helper");
  const o = service.createOrder({
    type: "Repair Or Alteration",
    newCustomer: {
      name: "Test Visitor",
      email: "visitor@example.com",
      phone: "70000000",
    },
    instructions: "Hem trousers",
    garment: "Trousers",
  });
  assert.equal(o.status, "Draft");
  assert.equal(o.price, null);
  assert.equal(o.expectedDate, null);
  assert.ok(!readStore().accounts.some((a) => a.customerId === o.customerId));
  service.login({
    email: "mahmoud.ag@thegoodfit.demo",
    password: "Tailor123!",
  });
  service.approve({
    orderId: o.id,
    price: 30,
    expectedDate: today(),
    assignedTo: "a2",
  });
  service.login({
    email: "sulaiman.hawwa@thegoodfit.demo",
    password: "Tailor123!",
  });
  service.transition({ orderId: o.id, status: "In Progress" });
  const publicOrder = service.tracking(o.trackingToken);
  assert.equal(publicOrder.status, "In Progress");
  for (const key of [
    "customer",
    "customerId",
    "payments",
    "price",
    "measurements",
    "instructions",
    "assignedTo",
  ])
    assert.equal(publicOrder[key], undefined);
});
test("Mailed garments cannot be approved before arrival", () => {
  reset();
  assert.throws(
    () =>
      service.approve({
        orderId: "AT-1002",
        price: 40,
        expectedDate: today(),
        assignedTo: "a2",
      }),
    /arrive/i,
  );
  service.transition({ orderId: "AT-1002", status: "Garment Received" });
  service.approve({
    orderId: "AT-1002",
    price: 40,
    expectedDate: today(),
    assignedTo: "a2",
  });
  assert.equal(service.order("AT-1002").status, "Queued");
});
test("Measurements are order-specific and revisions are retained", () => {
  reset("helper");
  const before = JSON.stringify(service.order("AT-1004").measurements);
  service.measurements({
    orderId: "AT-1001",
    values: { Chest: 95, Waist: 79 },
  });
  assert.equal(service.order("AT-1001").measurements.length, 2);
  assert.equal(JSON.stringify(service.order("AT-1004").measurements), before);
});
test("Fitting adjustments lead to another fitting and senior final readiness", () => {
  reset();
  service.transition({ orderId: "AT-1003", status: "In Progress" });
  service.transition({ orderId: "AT-1003", status: "Ready For Fitting" });
  const fitting = service
    .order("AT-1003")
    .fittings.find((f) => f.outcome === "Scheduled");
  service.fittingOutcome({
    orderId: "AT-1003",
    fittingId: fitting.id,
    outcome: "Approved",
    notes: "Customer approves the refined fit.",
  });
  service.transition({ orderId: "AT-1003", status: "Ready For Collection" });
  assert.equal(service.order("AT-1003").status, "Ready For Collection");
});
test("Price and date revisions require reasons and preserve audit entries", () => {
  reset();
  const oid = approved();
  assert.throws(
    () =>
      service.revise({
        orderId: oid,
        price: 100,
        expectedDate: today(),
        assignedTo: "a2",
        reason: "",
      }),
    /reason/i,
  );
  service.revise({
    orderId: oid,
    price: 100,
    expectedDate: today(),
    assignedTo: "a2",
    reason: "Customer requested an extra pocket.",
  });
  assert.match(service.order(oid).history.at(-1).note, /extra pocket/);
});
test("Payment validation, idempotency, refunds, and settled collection", () => {
  reset();
  const oid = approved();
  assert.throws(
    () =>
      service.payment({
        orderId: oid,
        amount: 100,
        kind: "Payment",
        method: "Cash",
        idempotencyKey: "bad",
      }),
    /exceeds/,
  );
  const p = {
    orderId: oid,
    amount: 40,
    kind: "Payment",
    method: "Cash",
    idempotencyKey: "same",
  };
  service.payment(p);
  assert.throws(() => service.payment(p), /already/);
  service.payment({
    ...p,
    amount: 10,
    kind: "Refund",
    idempotencyKey: "refund",
  });
  assert.equal(balance(service.order(oid)), 60);
  service.transition({ orderId: oid, status: "In Progress" });
  service.transition({ orderId: oid, status: "Ready For Collection" });
  assert.throws(
    () => service.transition({ orderId: oid, status: "Collected" }),
    /Settle/,
  );
});
test("Final senior protection and account history preservation", () => {
  reset();
  assert.throws(
    () => service.saveStaff({ id: "a3", role: "helper", active: true }),
    /final active senior/i,
  );
  assert.throws(
    () => service.saveStaff({ id: "a3", role: "senior", active: false }),
    /final active senior/i,
  );
  service.saveStaff({ id: "a2", role: "helper", active: false });
  assert.equal(service.order("AT-1001").assignedTo, "a2");
});
test("Tracking invalid, expired, revoked states and no authorization leak", () => {
  reset();
  assert.throws(() => service.tracking("bad"), /Invalid/);
  assert.throws(() => service.tracking("expired-demo"), /expired/);
  service.revoke({ orderId: "AT-1001" });
  assert.throws(() => service.tracking("private-at-1001-7f9c"), /revoked/);
});
test("Fractional fabric prices are snapshotted and inventory settings do not rewrite sales", () => {
  reset();
  const o = service.createOrder({
    type: "Fabric Sale",
    customerId: "c2",
    fabricLines: [{ fabricId: "f1", quantity: 2.5 }],
  });
  assert.equal(o.price, 60);
  service.fabricSettings({ fabricId: "f1", price: 30, threshold: 5 });
  assert.equal(service.order(o.id).fabricLines[0].pricePerMetre, 24);
});
test("A senior can create fabric and record opening stock exactly once", () => {
  reset();
  const fabric = service.createFabric({
    name: "Test Twill",
    material: "Cotton",
    color: "Stone",
    description: "A sturdy twill.",
    price: 20,
    threshold: 4,
  });
  assert.deepEqual(stockFor(readStore().movements, fabric.id), {
    physical: 0,
    reserved: 0,
    available: 0,
  });
  service.stock({
    fabricId: fabric.id,
    kind: "Opening Stock",
    physicalChange: 10,
    reason: "Initial count",
  });
  assert.equal(stockFor(readStore().movements, fabric.id).available, 10);
  assert.throws(
    () =>
      service.stock({
        fabricId: fabric.id,
        kind: "Opening Stock",
        physicalChange: 2,
        reason: "Duplicate opening",
      }),
    /already/,
  );
  service.login({
    email: "sulaiman.hawwa@thegoodfit.demo",
    password: "Tailor123!",
  });
  assert.throws(() => service.createFabric({}), /denied/i);
});
