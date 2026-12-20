import { test } from "node:test";
import { demoLogins } from "../../src/mocks/demoAccounts.js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { one } from "../../server/db/pool.js";
import { withStudio } from "./harness.js";

function client(url) {
  let cookie = "";
  return async function request(path, body, expected = 200) {
    const response = await fetch(url + "/api" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: url,
        Cookie: cookie,
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    const set = response.headers.getSetCookie();
    if (set.length) {
      assert.match(set[0], /httponly/i);
      cookie = set.map((s) => s.split(";")[0]).join("; ");
    }
    if (expected === null) return { status: response.status, data };
    assert.equal(
      response.status,
      expected,
      path + " " + (data?.message ?? response.status),
    );
    return data;
  };
}
const sale = (fabricId, quantity) => ({
  type: "Fabric Sale",
  idempotencyKey: randomUUID(),
  fabricLines: [{ fabricId, quantity }],
});
const agreement = { assignedTo: "a2", price: 150, expectedDate: "2099-07-05" };
const service = () => ({
  type: "Custom Tailoring",
  garment: "Jacket",
  instructions: "Add pockets",
  idempotencyKey: randomUUID(),
});
const pay = (orderId, amount) => ({
  orderId,
  amount,
  method: "Cash",
  kind: "Payment",
  idempotencyKey: randomUUID(),
});
const action = (request, orderId, name, body = {}, status) =>
  request("/orders/" + orderId + "/" + name, { orderId, ...body }, status);

test("MySQL studio", async (t) =>
  withStudio(async (url, pool) => {
    const publicApi = client(url),
      customer = client(url),
      helper = client(url),
      senior = client(url);
    const login = async (request, role) => {
      const account = await request("/auth/login", {
        email: demoLogins[role].email,
        password: "Tailor123!",
      });
      assert.equal(account.role, role);
      assert.equal(Object.hasOwn(account, "password_hash"), false);
      assert.deepEqual(await request("/auth/session"), account);
    };
    for (const [request, role] of [
      [customer, "customer"],
      [helper, "helper"],
      [senior, "senior"],
    ])
      await login(request, role);
    const stock = async (id = "f1") =>
      (await senior("/inventory")).find((f) => f.id === id);
    await t.test(
      "sessions, registration, permissions and the public catalog",
      async () => {
        assert.equal(await publicApi("/auth/session"), null);
        assert.ok((await publicApi("/catalog")).designs.length);
        await publicApi("/orders", undefined, 401);
        await customer("/orders/AT-1003", undefined, 403);
        await helper("/staff", undefined, 403);
        await helper("/inventory", undefined, 403);
        await senior("/demo/reset", {}, 404);
        const person = {
          name: "Test Client",
          email: "test@example.com",
          password: "Test-password-01",
          role: "senior",
        };
        const user = await publicApi("/auth/register", person);
        assert.equal(user.role, "customer");
        assert.deepEqual(await publicApi("/orders"), []);
        await publicApi("/auth/logout", {});
        assert.equal(await publicApi("/auth/session"), null);
        await publicApi("/auth/register", person, 409);
        assert.equal(
          (await senior("/customers")).filter((c) => c.email === person.email)
            .length,
          1,
        );
        assert.match(
          (
            await one(
              pool,
              "SELECT password_hash FROM user_accounts WHERE account_id=?",
              [user.id],
            )
          ).password_hash,
          /^scrypt\$/,
        );
      },
    );

    await t.test(
      "customer search pages, phone formatting and scoped measurements",
      async () => {
        await customer("/customers/search?q=Leila", undefined, 403);
        const { items } = await helper("/customers/search?q=70555014");
        assert.deepEqual(
          items.map((c) => c.id),
          ["c1"],
        );
        assert.deepEqual(Object.keys(items[0]).sort(), [
          "email",
          "id",
          "name",
          "phone",
        ]);
        assert.equal((await helper("/customers/c2/measurements")).length, 0);
        assert.equal(
          (await senior("/customers/c2/measurements"))[0].id,
          "AT-1005",
        );
        for (let n = 1; n <= 7; n++)
          await helper("/customers", {
            name: "Sample " + n,
            phone: "7000000" + n,
          });
        const page = await helper("/customers/search?q=sample");
        assert.equal(page.items.length, 6);
        assert.equal(page.more, true);
        assert.equal(
          (await helper("/customers/search?q=sample&page=1")).items[0].name,
          "Sample 7",
        );
      },
    );
    await t.test(
      "profile edits stay private, update linked contacts and revoke older sessions",
      async () => {
        const peer = client(url);
        const own = client(url);
        const details = {
          name: "Updated Profile",
          phone: "71123456",
          email: "profile@test.example",
        };
        await own("/auth/profile", details, 401);
        const user = await own("/auth/register", {
          name: "Original",
          email: "profile@test.example",
          password: "Original123!",
        });
        await peer("/auth/login", {
          email: user.email,
          password: "Original123!",
        });
        await own("/auth/profile", { ...details, role: "senior" }, 400);
        await own("/auth/profile", { ...details, phone: "invalid" }, 400);
        const saved = await own("/auth/profile", details);
        assert.equal(saved.phone, details.phone);
        assert.equal(saved.role, "customer");
        const contact = (await senior("/customers/search?q=71123456")).items[0];
        assert.equal(contact.id, user.customerId);
        assert.equal(contact.name, details.name);
        await own(
          "/auth/profile",
          {
            ...details,
            email: "customer@thegoodfit.demo",
            currentPassword: "Original123!",
          },
          409,
        );
        await own(
          "/auth/profile",
          {
            ...details,
            email: "new@test.example",
            currentPassword: "incorrect",
          },
          403,
        );
        await own("/auth/profile", {
          ...details,
          email: "new@test.example",
          currentPassword: "Original123!",
        });
        assert.equal(await peer("/auth/session"), null);
        await peer("/auth/login", {
          email: "new@test.example",
          password: "Original123!",
        });
        const change = {
          currentPassword: "Original123!",
          newPassword: "NewPassword!1",
        };
        await own(
          "/auth/password",
          { ...change, currentPassword: "not right" },
          403,
        );
        await own("/auth/password", change);
        assert.equal(await peer("/auth/session"), null);
        assert.equal((await own("/auth/session")).id, user.id);
        await peer(
          "/auth/login",
          { email: "new@test.example", password: "Original123!" },
          401,
        );
        await peer("/auth/login", {
          email: "new@test.example",
          password: "NewPassword!1",
        });
        for (const request of [helper, senior]) {
          const account = await request("/auth/session");
          const updated = await request("/auth/profile", {
            name: account.name,
            phone: "70123456",
            email: account.email,
          });
          assert.equal(updated.phone, "70123456");
          assert.equal(updated.role, account.role);
          assert.equal(Object.hasOwn(updated, "password_hash"), false);
        }
        assert.ok(
          (await senior("/staff")).every(
            (u) => !("phone" in u || "avatar" in u),
          ),
        );
      },
    );
    await t.test(
      "customer intake, revisions, helper work, fittings, payment, collection and private tracking",
      async () => {
        const original = await stock();
        const input = {
          ...service(),
          customerId: "c2",
          designId: "d1",
          measurements: { Chest: "94", Waist: "" },
          fabricLines: [{ fabricId: "f1", quantity: "1.25" }],
        };
        const o = await customer("/orders", input);
        const orderId = o.id;
        const act = (...args) => action(senior, orderId, ...args);
        const work = (...args) => action(helper, orderId, ...args);
        assert.equal(o.customerId, "c1");
        assert.equal(o.price, null);
        assert.equal(o.status, "Submitted");
        assert.equal((await stock()).reserved, original.reserved);
        await customer("/orders", input, 409);
        await work("approve", agreement, 403);
        await act("approve", { ...agreement, orderId: "AT-1001" }, 400);
        assert.equal((await act("approve", agreement)).status, "Queued");
        assert.equal((await stock()).reserved, original.reserved + 1.25);
        const revised = await act("revise", {
          ...agreement,
          reason: "Requested later pickup",
          expectedDate: "2099-07-06",
        });
        assert.equal(revised.history.at(-1).priorDate, agreement.expectedDate);
        await act("transition", {
          status: "On Hold",
          reason: "Confirm colour",
        });
        await act("transition", { status: "In Progress" }, 409);
        await act("transition", { status: "Queued" });
        await work("transition", { status: "In Progress" });
        await work("note", { note: "Private work note" });
        const measured = await work("measurements", {
          values: { Chest: "95.5" },
        });
        assert.deepEqual(
          measured.measurements.map((m) => m.values.Chest),
          [94, 95.5],
        );
        assert.ok(
          !(await customer("/orders/" + orderId)).history.some(
            (h) => h.action === "Work Note",
          ),
        );
        await work("consume");
        await work("consume", {}, 409);
        const slot = { date: "2099-06-30", time: "11:30" };
        const first = (await work("fitting", slot)).fittings.at(-1);
        await work("transition", { status: "Ready For Fitting" });
        await work("fittingOutcome", {
          fittingId: first.id,
          outcome: "No Show",
        });
        const second = (
          await work("fitting", { ...slot, time: "12:30" })
        ).fittings.at(-1);
        await work("fittingOutcome", {
          fittingId: second.id,
          outcome: "Approved",
          notes: "Fits well",
        });
        await act("transition", { status: "Ready For Collection" });
        await act("transition", { status: "Collected" }, 409);
        const part = pay(orderId, "50.00");
        await senior("/payments", part);
        await senior("/payments", part, 409);
        await senior("/payments", pay(orderId, 101), 409);
        await senior("/payments", pay(orderId, 100));
        const done = await act("transition", { status: "Collected" });
        assert.ok(done.collectedAt);
        assert.equal((await stock()).physical, original.physical - 1.25);
        const path = "/tracking/" + o.trackingToken;
        const tracked = await publicApi(path);
        assert.deepEqual(Object.keys(tracked).sort(), [
          "expectedDate",
          "fittings",
          "history",
          "id",
          "status",
          "type",
        ]);
        assert.equal(tracked.status, "Collected");
        await act("revoke");
        await publicApi(path, undefined, 410);
        await publicApi("/tracking/unknown", undefined, 404);
        const expired = await customer("/orders/AT-1001");
        await pool.execute(`UPDATE tracking_links SET issued_at=UTC_TIMESTAMP()-INTERVAL 2 DAY,
       expires_at=UTC_TIMESTAMP()-INTERVAL 1 DAY WHERE order_id=1001`);
        await publicApi("/tracking/" + expired.trackingToken, undefined, 410);
        assert.equal(
          (await customer("/orders/AT-1001")).trackingToken,
          undefined,
        );
        const reports = await senior("/reports");
        assert.equal(
          reports.receipts.filter((p) => p.orderId === orderId).length,
          2,
        );
      },
    );

    await t.test(
      "mailed walk-in repair, appointment collision and reassignment",
      async () => {
        const o = await helper("/orders", {
          ...service(),
          type: "Repair Or Alteration",
          intakeMethod: "Mail",
          newCustomer: { name: "Walk In", phone: "76543210" },
        });
        assert.equal(o.status, "Awaiting Garment");
        await action(senior, o.id, "approve", agreement, 409);
        await action(helper, o.id, "transition", {
          status: "Garment Received",
        });
        await action(senior, o.id, "approve", agreement);
        const slot = { date: "2099-08-01", time: "11:00" };
        await action(helper, o.id, "fitting", slot);
        await action(helper, "AT-1001", "fitting", slot, 409);
        await action(senior, o.id, "revise", {
          ...agreement,
          assignedTo: "a3",
          reason: "Staff rotation",
        });
        await helper("/orders/" + o.id, undefined, 403);
        await action(senior, o.id, "transition", {
          status: "Cancelled",
          reason: "Customer request",
        });
      },
    );

    await t.test(
      "catalog changes, exact prices, ledger adjustments, competing reservations and rollback",
      async () => {
        const f = await senior("/inventory", {
          name: "Test Linen",
          price: "11.35",
          threshold: 1,
          color: "Pearl",
          material: "Linen",
          description: "Test stock",
        });
        const movement = {
          fabricId: f.id,
          kind: "Opening Stock",
          physicalChange: 3,
          reason: "Count",
          idempotencyKey: randomUUID(),
        };
        await senior("/inventory/movements", movement);
        await senior(
          "/inventory/movements",
          { ...movement, idempotencyKey: randomUUID() },
          409,
        );
        await senior("/inventory/settings", {
          fabricId: f.id,
          threshold: 1,
          price: "12.50",
        });
        const stale = sale(f.id, 1);
        stale.fabricLines[0].pricePerMetre = 11.35;
        await customer("/orders", stale, 409);
        const buyer = client(url);
        await login(buyer, "customer");
        const attempts = await Promise.all([
          customer("/orders", sale(f.id, 2), null),
          buyer("/orders", sale(f.id, 2), null),
        ]);
        assert.deepEqual(attempts.map((x) => x.status).sort(), [200, 409]);
        const winner = attempts.find((x) => x.status === 200).data;
        assert.equal((await stock(f.id)).available, 1);
        await action(senior, winner.id, "transition", {
          status: "Cancelled",
          reason: "Release fabric",
        });
        const before = (await senior("/customers")).length;
        const bad = {
          ...sale(f.id, 2),
          newCustomer: { name: "Rolled Back", email: "rollback@example.com" },
          handover: { method: "Cash" },
        };
        bad.fabricLines.push({ fabricId: f.id, quantity: 2 });
        await senior("/orders", bad, 409);
        assert.equal((await senior("/customers")).length, before);
        assert.equal((await stock(f.id)).available, 3);
        const counter = await senior("/orders", {
          ...sale(f.id, 1.25),
          customerId: "c2",
          handover: { method: "Card" },
        });
        assert.equal(counter.status, "Collected");
        assert.equal(counter.payments[0].amount, 15.63);
        assert.equal((await stock(f.id)).available, 1.75);
        await senior(
          "/payments",
          { ...pay(counter.id, 16), kind: "Refund" },
          409,
        );
        await senior("/payments", { ...pay(counter.id, 5), kind: "Refund" });
        const delivery = {
          ...movement,
          kind: "Delivery",
          physicalChange: "0.5",
          idempotencyKey: randomUUID(),
        };
        await senior("/inventory/movements", delivery);
        await senior("/inventory/movements", delivery, 409);
        assert.equal((await stock(f.id)).physical, 2.25);
        await senior("/inventory/settings", {
          fabricId: f.id,
          threshold: 1,
          price: 20,
          archived: true,
        });
        await customer("/orders", sale(f.id, 1), 409);
        assert.equal(
          (await senior("/orders/" + counter.id)).fabricLines[0].pricePerMetre,
          12.5,
        );
      },
    );

    await t.test(
      "concurrent payments never exceed the same order balance",
      async () => {
        const saleOrder = await customer("/orders", sale("f1", 1));
        const payments = await Promise.all(
          [1, 2].map(() => senior("/payments", pay(saleOrder.id, 20), null)),
        );
        assert.deepEqual(payments.map((p) => p.status).sort(), [200, 409]);
        const updated = await customer("/orders/" + saleOrder.id);
        assert.equal(updated.payments.length, 1);
        assert.equal(updated.payments[0].amount, 20);
      },
    );
    await t.test(
      "senior administration, archive and session invalidation",
      async () => {
        const d = await senior("/designs", {
          name: "Suit",
          description: "Test",
          category: "Occasionwear",
          published: true,
          archived: false,
        });
        await senior("/designs", { ...d, archived: true });
        assert.ok(
          !(await publicApi("/catalog")).designs.some((x) => x.id === d.id),
        );
        await senior("/staff", { id: "a3", role: "helper", active: true }, 409);
        await senior("/staff", { id: "a2", role: "helper", active: false });
        assert.equal(await helper("/auth/session"), null);
        await helper("/orders", undefined, 401);
        assert.ok(
          (await senior("/staff")).find((a) => a.id === "a2").openOrders.length,
        );
      },
    );
  }));
