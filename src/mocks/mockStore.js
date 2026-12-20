import { createSeedData } from "./seedData.js";
import { staffUpdates } from "./demoAccounts.js";
import { storage } from "../utils/storage.js";
export const STORE_KEY = "the-good-fit-demo-v1";
export const SESSION_KEY = "the-good-fit-session-v1";
export function readStore() {
  const raw = storage.getItem(STORE_KEY);
  if (raw) {
    const data = JSON.parse(raw);
    if (data.version === 1) upgradeOrders(data);
    if (data.version === 2) {
      for (const { id, previous, name, email } of staffUpdates) {
        const user = data.accounts.find(
          (a) => a.id === id && a.email === previous,
        );
        if (user && !data.accounts.some((a) => a.email === email))
          Object.assign(user, { name, email });
      }
      const seed = createSeedData();
      for (const f of seed.fabrics.filter((f) =>
        ["f5", "f6", "f7"].includes(f.id),
      )) {
        if (data.fabrics.some((item) => item.id === f.id)) continue;
        data.fabrics.push(f);
        data.movements.push(seed.movements.find((m) => m.fabricId === f.id));
      }
      data.version = 3;
      writeStore(data);
    }
    return data;
  }
  const data = createSeedData();
  writeStore(data);
  return data;
}
// Upgrade existing presentations in place without changing links, prices or stock totals.
function upgradeOrders(data) {
  for (const order of data.orders) {
    order.currencyCode = "USD";
    order.trackingId = "link-" + order.id;
    order.trackingIssuedAt = order.createdAt;
    if (
      order.intakeMethod === "Mail" &&
      ["Draft", "Submitted"].includes(order.status)
    )
      order.status = "Awaiting Garment";
    let previous = null;
    for (const event of order.history) {
      if (event.action === "Request Approved") previous = "Queued";
      if (event.action !== "Status Updated") continue;
      event.fromStatus = previous;
      event.toStatus = event.note;
      previous = event.toStatus;
      if (previous === "Collected") order.collectedAt = event.time;
    }
    for (const [i, line] of order.fabricLines.entries()) {
      line.id = order.id + "-line-" + i;
      for (const move of data.movements.filter(
        (m) => m.orderId === order.id && m.fabricId === line.fabricId,
      ))
        move.lineId = line.id;
    }
    for (const [i, m] of order.measurements.entries()) {
      m.id = order.id + "-measure-" + i;
      m.revisionNo = i + 1;
    }
    for (const p of order.payments) {
      p.kind = p.amount < 0 ? "Refund" : "Payment";
      p.amount = Math.abs(p.amount);
    }
  }
  for (const move of data.movements) move.kind = move.reason.split(":")[0];
  data.version = 2;
}
export function writeStore(data) {
  storage.setItem(STORE_KEY, JSON.stringify(data));
}
export function currentAccount(data = readStore()) {
  const id = storage.getItem(SESSION_KEY);
  return data.accounts.find((a) => a.id === id && a.active) || null;
}
// A complete clone is committed once. A failed operation cannot leave half a stock transaction.
export function transaction(action) {
  const data = structuredClone(readStore());
  const result = action(data, currentAccount(data));
  writeStore(data);
  return structuredClone(result ?? null);
}
