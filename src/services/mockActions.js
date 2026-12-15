import {
  readStore,
  transaction,
  currentAccount,
  SESSION_KEY,
  writeStore,
} from "../mocks/mockStore.js";
import { createSeedData } from "../mocks/seedData.js";
import { storage } from "../utils/storage.js";
import {
  requireRole,
  requireOrder,
  canReadOrder,
} from "../utils/permissions.js";
import { allowedTransitions } from "../utils/orderRules.js";
import { stockFor, validateStock } from "../utils/inventoryCalculations.js";
import { balance, round, today } from "../utils/formatters.js";
import { positive, required, email } from "../utils/validators.js";
const id = (prefix) => prefix + "-" + crypto.randomUUID();
const stamp = () => new Date().toISOString();
const safeAccount = (a) => (a ? (({ password, ...rest }) => rest)(a) : null);
function history(order, actor, action, note = "") {
  order.history.push({
    id: id("h"),
    actorId: actor.id,
    action,
    note,
    time: stamp(),
  });
}
function getOrder(data, actor, orderId) {
  const order = data.orders.find((o) => o.id === orderId);
  requireOrder(actor, order);
  return order;
}
function movement(data, actor, line, order, physical, reservation, reason) {
  data.movements.push({
    id: id("mov"),
    fabricId: line.fabricId,
    orderId: order?.id,
    time: stamp(),
    actorId: actor.id,
    reason,
    physicalChange: physical,
    reservationChange: reservation,
  });
  validateStock(data.movements, line.fabricId);
}
function reserve(data, actor, order) {
  for (const line of order.fabricLines) {
    if (!line.reserved && !line.consumed) {
      movement(
        data,
        actor,
        line,
        order,
        0,
        line.quantity,
        "Order Confirmation",
      );
      line.reserved = true;
    }
  }
}
function consume(data, actor, order) {
  for (const line of order.fabricLines) {
    if (line.reserved && !line.consumed) {
      movement(
        data,
        actor,
        line,
        order,
        -line.quantity,
        -line.quantity,
        "Fabric Cut Or Sold",
      );
      line.reserved = false;
      line.consumed = true;
    }
  }
}
function release(data, actor, order) {
  for (const line of order.fabricLines)
    if (line.reserved && !line.consumed) {
      movement(
        data,
        actor,
        line,
        order,
        0,
        -line.quantity,
        "Cancellation Release",
      );
      line.reserved = false;
    }
}
function fabricLines(data, lines = []) {
  return lines.map((line) => {
    const fabric = data.fabrics.find((f) => f.id === line.fabricId);
    if (!fabric) throw new Error("Fabric not found.");
    return {
      fabricId: fabric.id,
      quantity: positive(line.quantity, "Metres"),
      pricePerMetre: fabric.price,
      reserved: false,
      consumed: false,
    };
  });
}
function addContact(data, input) {
  const contact = {
    id: id("c"),
    name: required(input.name, "Customer name"),
    email: email(input.email),
    phone: required(input.phone, "Phone"),
    notes: input.notes || "",
  };
  data.customers.push(contact);
  return contact;
}
export const mockActions = {
  session: () => safeAccount(currentAccount()),
  login: (input) => {
    const account = readStore().accounts.find(
      (a) =>
        a.email === input.email.toLowerCase().trim() &&
        a.password === input.password &&
        a.active,
    );
    if (!account)
      throw new Error(
        "Email or password is incorrect, or this account is inactive.",
      );
    storage.setItem(SESSION_KEY, account.id);
    return safeAccount(account);
  },
  logout: () => storage.removeItem(SESSION_KEY),
  register: (input) =>
    transaction((data) => {
      const address = email(input.email);
      if (data.accounts.some((a) => a.email === address))
        throw new Error("An account with this email already exists.");
      if (input.password.length < 8)
        throw new Error("Use a password with at least 8 characters.");
      const customer = addContact(data, { ...input, email: address });
      const account = {
        id: id("a"),
        customerId: customer.id,
        name: customer.name,
        email: address,
        password: input.password,
        role: "customer",
        active: true,
      };
      data.accounts.push(account);
      storage.setItem(SESSION_KEY, account.id);
      return safeAccount(account);
    }),
  catalog: () => {
    const d = readStore();
    return {
      designs: d.designs.filter((x) => x.published && !x.archived),
      fabrics: d.fabrics.map((f) => ({ ...f, ...stockFor(d.movements, f.id) })),
    };
  },
  orders: () => {
    const d = readStore(),
      a = currentAccount(d);
    requireRole(a, ["customer", "helper", "senior"]);
    return d.orders
      .filter((o) => canReadOrder(a, o))
      .map((o) => ({
        ...o,
        customerName: d.customers.find((c) => c.id === o.customerId)?.name,
        assignedName: d.accounts.find((account) => account.id === o.assignedTo)
          ?.name,
      }));
  },
  order: (orderId) => {
    const d = readStore(),
      a = currentAccount(d),
      o = getOrder(d, a, orderId);
    return {
      ...o,
      customer: d.customers.find((c) => c.id === o.customerId),
      staff: d.accounts
        .filter((a) => ["senior", "helper"].includes(a.role))
        .map(safeAccount),
      fabrics: d.fabrics,
      design: d.designs.find((x) => x.id === o.designId),
    };
  },
  createOrder: (input) =>
    transaction((d, a) => {
      requireRole(a, ["customer", "helper", "senior"]);
      if (input.type === "Fabric Sale" && a.role === "helper")
        throw new Error("Only the senior can record a counter fabric sale.");
      let customerId = a.role === "customer" ? a.customerId : input.customerId;
      if (a.role !== "customer" && input.newCustomer)
        customerId = addContact(d, input.newCustomer).id;
      if (!d.customers.some((c) => c.id === customerId))
        throw new Error("Choose or create a customer.");
      if (
        !["Custom Tailoring", "Repair Or Alteration", "Fabric Sale"].includes(
          input.type,
        )
      )
        throw new Error("Choose an order type.");
      const lines = fabricLines(d, input.fabricLines);
      if (input.type === "Fabric Sale" && !lines.length)
        throw new Error("Add fabric before checkout.");
      if (input.type !== "Fabric Sale")
        required(input.instructions, "Instructions");
      const order = {
        id: "AT-" + d.nextOrder++,
        customerId,
        type: input.type,
        source: a.role === "customer" ? "Web" : "In Store",
        createdBy: a.id,
        assignedTo: a.role === "helper" ? a.id : null,
        status:
          a.role === "helper"
            ? "Draft"
            : input.type === "Fabric Sale"
              ? "Ready For Collection"
              : input.type === "Repair Or Alteration" &&
                  input.intakeMethod === "Mail"
                ? "Awaiting Garment"
                : "Submitted",
        price:
          input.type === "Fabric Sale"
            ? round(
                lines.reduce((sum, l) => sum + l.quantity * l.pricePerMetre, 0),
              )
            : null,
        expectedDate: null,
        createdAt: stamp(),
        designId: input.designId || null,
        garment: input.garment || "",
        instructions:
          input.instructions || "Fabric purchase for shop collection.",
        intakeMethod: input.intakeMethod || "Shop Drop-Off",
        fabricLines: lines,
        measurements: [],
        fittings: [],
        payments: [],
        history: [],
        trackingToken: crypto.randomUUID(),
        trackingExpires: new Date(Date.now() + 365 * 86400000)
          .toISOString()
          .slice(0, 10),
        trackingRevoked: false,
      };
      if (input.measurements) {
        const values = {};
        for (const [key, value] of Object.entries(input.measurements))
          if (value !== "") values[key] = positive(value, key);
        if (Object.keys(values).length)
          order.measurements.push({
            id: id("m"),
            actorId: a.id,
            time: stamp(),
            values,
          });
      }
      history(order, a, "Order Created", order.source + " request");
      if (order.type === "Fabric Sale") reserve(d, a, order);
      d.orders.push(order);
      return order;
    }),
  approve: ({ orderId, price, expectedDate, assignedTo }) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const o = getOrder(d, a, orderId);
      if (
        !["Draft", "Submitted", "Garment Received"].includes(o.status) ||
        o.type === "Fabric Sale"
      )
        throw new Error(
          "This request is not ready for approval. Mailed garments must arrive first.",
        );
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) || expectedDate < today())
        throw new Error("Enter an expected date today or later.");
      const staff = d.accounts.find(
        (x) =>
          x.id === assignedTo &&
          x.active &&
          ["helper", "senior"].includes(x.role),
      );
      if (!staff) throw new Error("Select an active tailor.");
      o.price = positive(price);
      o.expectedDate = expectedDate;
      o.assignedTo = assignedTo;
      o.status = "Queued";
      reserve(d, a, o);
      history(
        o,
        a,
        "Request Approved",
        `Agreed ${o.price}; expected ${expectedDate}; assigned to ${staff.name}.`,
      );
      return o;
    }),
  transition: ({ orderId, status }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      if (!allowedTransitions(o, a.role).includes(status))
        throw new Error("This status change is not permitted.");
      if (
        status === "Ready For Collection" &&
        o.type === "Custom Tailoring" &&
        !o.fittings.some((f) => f.outcome === "Approved")
      )
        throw new Error("Record an approved fitting before final readiness.");
      if (status === "Collected" && balance(o) !== 0)
        throw new Error("Settle the outstanding balance before handover.");
      if (status === "Cancelled") release(d, a, o);
      if (status === "Collected") consume(d, a, o);
      o.status = status;
      history(o, a, "Status Updated", status);
      return o;
    }),
  revise: ({ orderId, expectedDate, price, assignedTo, reason }) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const o = getOrder(d, a, orderId);
      if (!o.expectedDate || ["Collected", "Cancelled"].includes(o.status))
        throw new Error(
          "Approve an active service order before revising its agreement.",
        );
      required(reason, "Revision reason");
      if (!expectedDate || expectedDate < today())
        throw new Error("Enter an expected date today or later.");
      const previous = `${o.expectedDate}, ${o.price}, ${o.assignedTo}`;
      o.expectedDate = expectedDate;
      o.price = positive(price);
      if (o.price < o.payments.reduce((s, p) => s + p.amount, 0))
        throw new Error("Refund excess payments before reducing the price.");
      if (
        !d.accounts.some(
          (x) =>
            x.id === assignedTo &&
            x.active &&
            ["helper", "senior"].includes(x.role),
        )
      )
        throw new Error("Choose an active tailor.");
      o.assignedTo = assignedTo;
      history(
        o,
        a,
        "Agreement Revised",
        `${previous} -> ${expectedDate}, ${o.price}, ${assignedTo}. ${reason}`,
      );
      return o;
    }),
  note: ({ orderId, note }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      history(o, a, "Work Note", required(note, "Note"));
      return o;
    }),
  measurements: ({ orderId, values }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      const valid = {};
      for (const [k, v] of Object.entries(values))
        if (v !== "") valid[k] = positive(v, k);
      if (!Object.keys(valid).length)
        throw new Error("Enter at least one measurement.");
      o.measurements.push({
        id: id("m"),
        values: valid,
        actorId: a.id,
        time: stamp(),
      });
      history(
        o,
        a,
        "Measurements Recorded",
        "New order-specific revision in centimetres.",
      );
      return o;
    }),
  consume: ({ orderId }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      if (
        !["In Progress", "Adjustments Required"].includes(o.status) ||
        !o.fabricLines.some((l) => l.reserved)
      )
        throw new Error(
          "There is no reserved fabric to cut for this active job.",
        );
      consume(d, a, o);
      history(
        o,
        a,
        "Fabric Consumed",
        "Reserved fabric was cut for this order.",
      );
      return o;
    }),
  fitting: ({ orderId, date, time, notes }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      if (
        o.type === "Fabric Sale" ||
        [
          "Draft",
          "Submitted",
          "Awaiting Garment",
          "Cancelled",
          "Collected",
        ].includes(o.status)
      )
        throw new Error(
          "Approve an active service job before scheduling a fitting.",
        );
      if (!date || date < today() || !/^\d{2}:\d{2}$/.test(time))
        throw new Error("Choose a valid future appointment date and time.");
      if (
        d.orders.some(
          (x) =>
            x.assignedTo === o.assignedTo &&
            x.fittings.some(
              (f) =>
                f.date === date && f.time === time && f.outcome === "Scheduled",
            ),
        )
      )
        throw new Error("This tailor already has a fitting at that time.");
      o.fittings.push({
        id: id("fit"),
        date,
        time,
        notes: notes || "",
        outcome: "Scheduled",
        actorId: a.id,
      });
      history(o, a, "Fitting Scheduled", `${date} ${time}`);
      return o;
    }),
  fittingOutcome: ({ orderId, fittingId, outcome, notes }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      if (o.status !== "Ready For Fitting")
        throw new Error(
          "Set the job to Ready For Fitting before recording feedback.",
        );
      const f = o.fittings.find((x) => x.id === fittingId);
      if (
        !f ||
        f.outcome !== "Scheduled" ||
        !["Approved", "Adjustments Required"].includes(outcome)
      )
        throw new Error("Choose an unfinished fitting and a valid outcome.");
      f.outcome = outcome;
      f.notes = required(notes, "Customer feedback");
      f.actorId = a.id;
      f.recordedAt = stamp();
      if (outcome === "Adjustments Required") o.status = outcome;
      history(o, a, "Fitting Feedback", outcome + ": " + notes);
      return o;
    }),
  payment: ({ orderId, amount, kind, method, reference, idempotencyKey }) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const o = getOrder(d, a, orderId);
      if (d.processedKeys.includes(idempotencyKey))
        throw new Error("This payment has already been recorded.");
      if (!idempotencyKey) throw new Error("A transaction key is required.");
      if (o.price == null)
        throw new Error("Agree a price before recording a payment.");
      const value = positive(amount);
      if (!["Cash", "Card", "Bank Transfer"].includes(method))
        throw new Error("Choose a payment method.");
      const net = round(o.price - balance(o));
      if (kind === "Refund" ? value > net : value > balance(o))
        throw new Error(
          "Amount exceeds the refundable amount or outstanding balance.",
        );
      if (!["Payment", "Refund"].includes(kind))
        throw new Error("Choose a transaction type.");
      o.payments.push({
        id: id("p"),
        amount: kind === "Refund" ? -value : value,
        method,
        reference: reference || "",
        time: stamp(),
        actorId: a.id,
      });
      d.processedKeys.push(idempotencyKey);
      history(o, a, kind + " Recorded", `${value} by ${method}`);
      return o;
    }),
  tracking: (token) => {
    const d = readStore();
    if (token === "expired-demo")
      throw new Error(
        "This tracking link has expired. Please contact the studio.",
      );
    if (token === "revoked-demo")
      throw new Error(
        "This tracking link has been revoked. Please contact the studio.",
      );
    const o = d.orders.find((x) => x.trackingToken === token);
    if (!o)
      throw new Error(
        "Invalid tracking code. Check your private link or contact the studio.",
      );
    if (o.trackingRevoked)
      throw new Error("This tracking link has been revoked.");
    if (o.trackingExpires < today())
      throw new Error("This tracking link has expired.");
    return {
      id: o.id,
      type: o.type,
      status: o.status,
      expectedDate: o.expectedDate,
      history: o.history
        .filter(
          (h) =>
            h.action === "Status Updated" ||
            h.action === "Order Created" ||
            h.action === "Request Approved" ||
            h.action === "Fitting Feedback",
        )
        .map((h) => ({ time: h.time, action: h.action })),
      fittings: o.fittings.map(({ date, time, outcome }) => ({
        date,
        time,
        outcome,
      })),
    };
  },
  revoke: ({ orderId }) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const o = getOrder(d, a, orderId);
      o.trackingRevoked = true;
      history(o, a, "Tracking Link Revoked");
      return o;
    }),
  customers: () => {
    const d = readStore(),
      a = currentAccount(d);
    requireRole(a, ["helper", "senior"]);
    return d.customers.map((c) => ({
      ...c,
      orders: d.orders.filter(
        (o) => o.customerId === c.id && canReadOrder(a, o),
      ),
    }));
  },
  createCustomer: (input) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      return addContact(d, input);
    }),
  staff: () => {
    const d = readStore();
    requireRole(currentAccount(d), ["senior"]);
    return d.accounts
      .filter((x) => ["helper", "senior"].includes(x.role))
      .map(safeAccount);
  },
  saveStaff: (input) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      if (!["helper", "senior"].includes(input.role))
        throw new Error("Choose a valid staff role.");
      let account = d.accounts.find((x) => x.id === input.id);
      if (account) {
        if (
          account.role === "senior" &&
          account.active &&
          (!input.active || input.role !== "senior") &&
          d.accounts.filter((x) => x.role === "senior" && x.active).length === 1
        )
          throw new Error(
            "The final active senior account must remain active and senior.",
          );
        account.role = input.role;
        account.active = Boolean(input.active);
      } else {
        const address = email(input.email);
        if (d.accounts.some((x) => x.email === address))
          throw new Error("Email already exists.");
        if ((input.password || "").length < 8)
          throw new Error(
            "Use at least 8 characters for the temporary password.",
          );
        account = {
          id: id("a"),
          name: required(input.name, "Name"),
          email: address,
          password: input.password,
          role: input.role,
          active: true,
        };
        d.accounts.push(account);
      }
      return safeAccount(account);
    }),
  manageDesigns: () => {
    const d = readStore();
    requireRole(currentAccount(d), ["senior"]);
    return d.designs;
  },
  saveDesign: (input) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const existing = d.designs.find((x) => x.id === input.id);
      const design = {
        id: existing?.id || id("d"),
        name: required(input.name, "Design name"),
        category: required(input.category, "Category"),
        description: required(input.description, "Description"),
        image: input.image || "/images/blazer.jpg",
        published: Boolean(input.published),
        archived: Boolean(input.archived),
      };
      if (existing) Object.assign(existing, design);
      else d.designs.push(design);
      return design;
    }),
  inventory: () => {
    const d = readStore();
    requireRole(currentAccount(d), ["senior"]);
    return d.fabrics.map((f) => ({
      ...f,
      ...stockFor(d.movements, f.id),
      movements: d.movements.filter((m) => m.fabricId === f.id),
    }));
  },
  stock: (input) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const f = d.fabrics.find((x) => x.id === input.fabricId);
      if (!f) throw new Error("Fabric not found.");
      const change = Number(input.physicalChange);
      if (
        !Number.isFinite(change) ||
        !change ||
        Math.abs(change * 100 - Math.round(change * 100)) > 0.00001
      )
        throw new Error(
          "Enter a nonzero stock change with at most two decimals.",
        );
      if (
        !["Opening Stock", "Delivery", "Consumption", "Correction"].includes(
          input.kind,
        )
      )
        throw new Error("Choose a stock movement type.");
      if (["Opening Stock", "Delivery"].includes(input.kind) && change < 0)
        throw new Error("Deliveries and opening stock must be positive.");
      if (input.kind === "Consumption" && change > 0)
        throw new Error("Consumption must reduce physical stock.");
      if (
        input.kind === "Opening Stock" &&
        d.movements.some((m) => m.fabricId === f.id)
      )
        throw new Error(
          "Opening stock has already been recorded. Use a delivery or correction.",
        );
      movement(
        d,
        a,
        { fabricId: f.id },
        null,
        change,
        0,
        input.kind + ": " + required(input.reason, "Reason"),
      );
      return stockFor(d.movements, f.id);
    }),
  createFabric: (input) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const fabric = {
        id: id("f"),
        name: required(input.name, "Fabric name"),
        material: required(input.material, "Material"),
        color: required(input.color, "Colour"),
        description: required(input.description, "Description"),
        image: input.image || "/images/linen.jpg",
        price: positive(input.price),
        threshold: positive(input.threshold, "Reorder threshold"),
      };
      d.fabrics.push(fabric);
      return fabric;
    }),
  fabricSettings: (input) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const f = d.fabrics.find((x) => x.id === input.fabricId);
      if (!f) throw new Error("Fabric not found.");
      f.price = positive(input.price);
      f.threshold = positive(input.threshold, "Reorder threshold");
      return f;
    }),
  reports: () => {
    const d = readStore(),
      a = currentAccount(d);
    requireRole(a, ["senior"]);
    return {
      orders: d.orders,
      receipts: d.orders.flatMap((o) =>
        o.payments.map((p) => ({ ...p, orderId: o.id })),
      ),
      fabrics: d.fabrics.map((f) => ({ ...f, ...stockFor(d.movements, f.id) })),
    };
  },
  reset: () => {
    requireRole(currentAccount(), ["senior"]);
    writeStore(createSeedData());
    return true;
  },
};
