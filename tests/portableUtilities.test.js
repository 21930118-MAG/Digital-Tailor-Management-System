import test from "node:test";
import assert from "node:assert/strict";
import { createSafeStorage } from "../src/utils/storage.js";
import {
  buildTrackingLink,
  trackingCodeFromInput,
} from "../src/utils/trackingLinks.js";

test("Storage falls back when access to localStorage is blocked", () => {
  const storage = createSafeStorage(() => {
    throw new Error("SecurityError");
  });
  assert.equal(storage.getItem("cart"), null);
  storage.setItem("cart", '[{"quantity":2.5}]');
  assert.equal(storage.getItem("cart"), '[{"quantity":2.5}]');
  storage.removeItem("cart");
  assert.equal(storage.getItem("cart"), null);
  assert.equal(storage.isMemoryOnly(), true);
});
test("A quota error preserves the last written transaction in memory", () => {
  const backend = {
    getItem: () => '{"orders":[]}',
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  const storage = createSafeStorage(() => backend);
  storage.getItem("store");
  storage.setItem("store", '{"orders":[{"id":"AT-2000"}]}');
  assert.equal(JSON.parse(storage.getItem("store")).orders[0].id, "AT-2000");
  storage.removeItem("store");
  assert.equal(storage.getItem("store"), null);
});
test("Local tracking URLs preserve the actual HTML file and use hash routes", () => {
  const href =
    "file:///C:/Presentation%20Folder/Digital-Tailor-Demo.html#/staff/orders/AT-1001";
  assert.equal(
    buildTrackingLink("private-token", href),
    "file:///C:/Presentation%20Folder/Digital-Tailor-Demo.html#/track/private-token",
  );
  assert.equal(
    buildTrackingLink(
      "private-token",
      "https://studio.example/my-orders/AT-1001",
    ),
    "https://studio.example/track/private-token",
  );
  assert.equal(
    trackingCodeFromInput(buildTrackingLink("token with spaces", href)),
    "token with spaces",
  );
  assert.equal(
    trackingCodeFromInput("private-at-1001-7f9c"),
    "private-at-1001-7f9c",
  );
});
