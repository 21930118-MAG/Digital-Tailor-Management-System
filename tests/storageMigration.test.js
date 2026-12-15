import test from "node:test";
import assert from "node:assert/strict";
import { migrateDemoStorage } from "../src/mocks/storageMigration.js";

function memoryStorage(initial) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}
test("Rebranding preserves existing orders, contact links, session and cart", () => {
  const original = {
    accounts: [{ id: "a3", email: "senior@atelier.demo", active: true }],
    orders: [
      {
        id: "AT-2099",
        customerId: "c2",
        history: [{ action: "Request Approved" }],
      },
    ],
  };
  const storage = memoryStorage({
    "atelier-demo-v1": JSON.stringify(original),
    "atelier-session-v1": "a3",
    "atelier-cart-v1": '[{"fabricId":"f1","quantity":2.5}]',
  });
  migrateDemoStorage(storage);
  const result = JSON.parse(storage.getItem("the-good-fit-demo-v1"));
  assert.deepEqual(result.orders, original.orders);
  assert.equal(result.accounts[0].email, "senior@thegoodfit.demo");
  assert.equal(storage.getItem("the-good-fit-session-v1"), "a3");
  assert.equal(
    JSON.parse(storage.getItem("the-good-fit-cart-v1"))[0].quantity,
    2.5,
  );
});
test("Migration never overwrites current data or restores a signed-out legacy session", () => {
  const storage = memoryStorage({
    "the-good-fit-demo-v1": '{"orders":[]}',
    "atelier-demo-v1": '{"orders":[{"id":"old"}]}',
    "atelier-session-v1": "a3",
  });
  migrateDemoStorage(storage);
  assert.equal(storage.getItem("the-good-fit-demo-v1"), '{"orders":[]}');
  storage.removeItem("the-good-fit-session-v1");
  migrateDemoStorage(storage);
  assert.equal(storage.getItem("the-good-fit-session-v1"), null);
});
