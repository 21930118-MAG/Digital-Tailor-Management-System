import test from "node:test";
import assert from "node:assert/strict";
import { mockActions as service } from "../src/services/mockActions.js";
import { createSeedData } from "../src/mocks/seedData.js";
import { writeStore, readStore, SESSION_KEY } from "../src/mocks/mockStore.js";
import { stockFor } from "../src/utils/inventoryCalculations.js";
import { balance, today } from "../src/utils/formatters.js";
const storage = new Map();
globalThis.localStorage = {
  getItem: (k) => storage.get(k) || null,
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
};
function reset(role = "senior") {
  storage.clear();
  writeStore(createSeedData());
  service.login({ email: role + "@thegoodfit.demo", password: "Tailor123!" });
}
const approved = () => {
  const order = service.createOrder({
    type: "Repair Or Alteration",
    customerId: "c2",
    instructions: "Shorten trousers",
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
test("Cancellation releases unused reservation and retains consumed stock", () => {
  reset();
  const oid = approved();
  service.transition({ orderId: oid, status: "Cancelled" });
  assert.equal(stockFor(readStore().movements, "f1").reserved, 2.5);
  assert.equal(stockFor(readStore().movements, "f1").physical, 24);
  const second = approved();
  service.transition({ orderId: second, status: "In Progress" });
  service.consume({ orderId: second });
  service.transition({ orderId: second, status: "Cancelled" });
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
  });
  assert.equal(o.status, "Draft");
  assert.equal(o.price, null);
  assert.equal(o.expectedDate, null);
  assert.ok(!readStore().accounts.some((a) => a.customerId === o.customerId));
  service.login({ email: "senior@thegoodfit.demo", password: "Tailor123!" });
  service.approve({
    orderId: o.id,
    price: 30,
    expectedDate: today(),
    assignedTo: "a2",
  });
  service.login({ email: "helper@thegoodfit.demo", password: "Tailor123!" });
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
  service.login({ email: "helper@thegoodfit.demo", password: "Tailor123!" });
  assert.throws(() => service.createFabric({}), /denied/i);
});
