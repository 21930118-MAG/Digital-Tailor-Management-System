import {
  readStore,
  transaction,
  currentAccount,
  SESSION_KEY,
  writeStore,
} from "../mocks/mockStore.js";
import { createSeedData } from "../mocks/seedData.js";
import { matchContacts } from "../utils/customerSearch.js";
import { storage } from "../utils/storage.js";
import {
  requireRole,
  requireOrder,
  canReadOrder,
} from "../utils/permissions.js";
import {
  allowedTransitions,
  canApprove,
  canSchedule,
  isClosed,
  TYPES,
} from "../utils/orderRules.js";
import { stockFor, validateStock } from "../utils/inventoryCalculations.js";
import { balance, netPaid, fabricTotal, today } from "../utils/formatters.js";
import { positive, required, email, validDay } from "../utils/validators.js";
const id = (prefix) => prefix + "-" + crypto.randomUUID();
const stamp = () => new Date().toISOString();
const safeAccount = (a) =>
  a ? (({ password, avatar, phone, ...rest }) => rest)(a) : null;
function ownAccount(data, account) {
  if (!account) return null;
  const customer = data.customers.find((c) => c.id === account.customerId);
  return {
    ...safeAccount(account),
    phone: customer?.phone ?? account.phone ?? "",
    avatar: account.avatar ?? null,
  };
}
function verifyCurrent(account, password) {
  if (account.password !== password)
    throw new Error("The current password is incorrect.");
}
function history(order, actor, action, note = "", changes = {}) {
  order.history.push({
    id: id("h"),
    actorId: actor.id,
    action,
    note,
    time: stamp(),
    ...changes,
  });
}
function setStage(
  order,
  actor,
  status,
  note,
  action = "Status Updated",
  changes = {},
) {
  history(order, actor, action, note, {
    fromStatus: order.status,
    toStatus: status,
    ...changes,
  });
  order.status = status;
  if (status === "Collected") order.collectedAt = order.history.at(-1).time;
}
function rememberAction(data, key) {
  if (!key) return;
  if (data.processedKeys.includes(key))
    throw new Error("This transaction has already been recorded.");
  data.processedKeys.push(key);
}
function orderView(order, actor) {
  if (actor.role !== "customer") return order;
  return {
    ...order,
    history: order.history
      .filter((h) => h.action !== "Work Note")
      .map((h) => ({
        id: h.id,
        action: h.action,
        time: h.time,
        note: h.toStatus || h.newDate || "",
      })),
  };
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
    lineId: line.id ?? null,
    kind: reason.split(":")[0],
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
    if (!fabric || fabric.archived)
      throw new Error("This fabric is unavailable. Choose another fabric.");
    if (line.pricePerMetre != null && line.pricePerMetre !== fabric.price)
      throw new Error(
        "The fabric price changed. Remove the item and add it again at the current price.",
      );
    return {
      id: id("line"),
      fabricId: fabric.id,
      quantity: positive(line.quantity, "Metres"),
      pricePerMetre: fabric.price,
      reserved: false,
      consumed: false,
    };
  });
}
function addContact(data, input) {
  const phone = input.phone?.trim() || "";
  const address = input.email?.trim() || "";
  if (!phone && !address)
    throw new Error("Enter a phone number or an email address.");
  if (
    phone &&
    (!/^\+?[\d\s().-]+$/.test(phone) || phone.replace(/\D/g, "").length < 6)
  )
    throw new Error("Enter a valid contact phone number.");
  const contact = {
    id: id("c"),
    name: required(input.name, "Customer name"),
    email: address ? email(address) : "",
    phone,
    createdAt: stamp(),
    notes: input.notes || "",
  };
  data.customers.push(contact);
  return contact;
}
function recordPayment(o, actor, { amount, kind, method, reference }) {
  if (o.price == null)
    throw new Error("Agree a price before recording a payment.");
  if (kind !== "Refund" && isClosed(o))
    throw new Error("New payments require an active order.");
  const value = positive(amount);
  if (!["Cash", "Card", "Bank Transfer"].includes(method))
    throw new Error("Choose a payment method.");
  if (!["Payment", "Refund"].includes(kind))
    throw new Error("Choose a transaction type.");
  if (kind === "Refund" ? value > netPaid(o.payments) : value > balance(o))
    throw new Error(
      "Amount exceeds the refundable amount or outstanding balance.",
    );
  o.payments.push({
    id: id("p"),
    kind,
    amount: value,
    method,
    reference: reference?.trim() || "",
    time: stamp(),
    actorId: actor.id,
  });
  history(o, actor, kind + " Recorded", `${value} by ${method}`);
}
export const mockActions = {
  session: () => {
    const data = readStore();
    return ownAccount(data, currentAccount(data));
  },
  login: (input) => {
    const data = readStore();
    const account = data.accounts.find(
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
    return ownAccount(data, account);
  },
  profile: (input) =>
    transaction((data, actor) => {
      requireRole(actor, ["customer", "helper", "senior"]);
      const name = required(input.name, "Full name");
      const address = email(input.email);
      const phone = input.phone.trim();
      if (name.length > 150 || address.length > 254)
        throw new Error("Please shorten the name or email address.");
      if (
        phone &&
        (phone.length > 40 ||
          !/^\+?[\d\s().-]+$/.test(phone) ||
          phone.replace(/\D/g, "").length < 6)
      )
        throw new Error("Invalid phone number.");
      const changed = address !== actor.email;
      if (changed) {
        verifyCurrent(actor, input.currentPassword);
        if (data.accounts.some((a) => a.email === address))
          throw new Error("This email is already in use.");
      }
      const customer = data.customers.find((c) => c.id === actor.customerId);
      if (customer) {
        customer.phone = phone;
        customer.name = name;
        if (changed) customer.email = address;
      } else actor.phone = phone;
      if (input.avatar !== undefined) {
        if (
          input.avatar !== null &&
          (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(
            input.avatar,
          ) ||
            input.avatar.length > 90000)
        )
          throw new Error("Use a JPEG profile photo.");
        actor.avatar = input.avatar;
      }
      actor.name = name;
      actor.email = address;
      return ownAccount(data, actor);
    }),
  password: ({ currentPassword, newPassword }) =>
    transaction((data, actor) => {
      requireRole(actor, ["customer", "helper", "senior"]);
      verifyCurrent(actor, currentPassword);
      if (!newPassword || newPassword.length < 8 || newPassword.length > 128)
        throw new Error("Use 8 to 128 characters.");
      if (newPassword === actor.password)
        throw new Error("Choose a different password.");
      actor.password = newPassword;
      return ownAccount(data, actor);
    }),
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
      return ownAccount(data, account);
    }),
  catalog: () => {
    const d = readStore();
    return {
      designs: d.designs.filter((x) => x.published && !x.archived),
      fabrics: d.fabrics
        .filter((f) => !f.archived)
        .map((f) => ({ ...f, ...stockFor(d.movements, f.id) })),
    };
  },
  orders: () => {
    const d = readStore(),
      a = currentAccount(d);
    requireRole(a, ["customer", "helper", "senior"]);
    return d.orders
      .filter((o) => canReadOrder(a, o))
      .map((o) => ({
        ...orderView(o, a),
        customerName: d.customers.find((c) => c.id === o.customerId)?.name,
        assignedName: d.accounts.find((account) => account.id === o.assignedTo)
          ?.name,
      }));
  },
  order: (orderId) => {
    const d = readStore(),
      a = currentAccount(d),
      o = getOrder(d, a, orderId);
    const { name, phone, email } = d.customers.find(
      (c) => c.id === o.customerId,
    );
    return {
      ...orderView(o, a),
      customer: { name, phone, email },
      staff: d.accounts
        .filter(
          (person) =>
            ["senior", "helper"].includes(person.role) &&
            (a.role !== "customer" ||
              person.id === o.assignedTo ||
              [...o.measurements, ...o.payments].some(
                (entry) => entry.actorId === person.id,
              )),
        )
        .map(({ id, name, active }) => ({ id, name, active })),
      fabrics: d.fabrics
        .filter((f) => o.fabricLines.some((line) => line.fabricId === f.id))
        .map((f) =>
          a.role === "customer"
            ? { id: f.id, name: f.name }
            : { ...f, ...stockFor(d.movements, f.id) },
        ),
      design: d.designs.find((x) => x.id === o.designId),
    };
  },
  createOrder: (input) =>
    transaction((d, a) => {
      requireRole(a, ["customer", "helper", "senior"]);
      rememberAction(d, input.idempotencyKey);
      if (input.type === "Fabric Sale" && a.role === "helper")
        throw new Error("Only the senior can record a counter fabric sale.");
      let customerId = a.role === "customer" ? a.customerId : input.customerId;
      if (a.role !== "customer" && input.newCustomer)
        customerId = addContact(d, input.newCustomer).id;
      if (!d.customers.some((c) => c.id === customerId))
        throw new Error("Choose or create a customer.");
      if (!TYPES.includes(input.type)) throw new Error("Choose an order type.");
      const sale = input.type === "Fabric Sale";
      const mailed =
        input.type === "Repair Or Alteration" && input.intakeMethod === "Mail";
      if (
        input.designId &&
        (input.type !== "Custom Tailoring" ||
          !d.designs.some(
            (item) =>
              item.id === input.designId && item.published && !item.archived,
          ))
      )
        throw new Error(
          "Choose a published tailoring design or your own idea.",
        );
      if (
        (input.intakeMethod &&
          !["Shop Drop-Off", "Mail"].includes(input.intakeMethod)) ||
        (input.intakeMethod === "Mail" && !mailed)
      )
        throw new Error("Choose a valid garment intake method.");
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
        status: mailed
          ? "Awaiting Garment"
          : sale
            ? "Ready For Collection"
            : a.role === "helper"
              ? "Draft"
              : "Submitted",
        price: sale ? positive(fabricTotal(lines), "Fabric total") : null,
        currencyCode: "USD",
        collectedAt: null,
        expectedDate: null,
        createdAt: stamp(),
        designId: input.designId || null,
        garment: sale
          ? "Fabric Collection"
          : required(input.garment, "Garment"),
        instructions:
          input.instructions || "Fabric purchase for shop collection.",
        intakeMethod: sale
          ? "Shop Collection"
          : input.intakeMethod || "Shop Drop-Off",
        fabricLines: lines,
        measurements: [],
        fittings: [],
        payments: [],
        history: [],
        trackingToken: crypto.randomUUID(),
        trackingId: id("link"),
        trackingIssuedAt: stamp(),
        trackingExpires: new Date(Date.now() + 365 * 86400000)
          .toISOString()
          .slice(0, 10),
        trackingRevoked: false,
      };
      if (input.measurements && !sale) {
        const values = {};
        for (const [key, value] of Object.entries(input.measurements))
          if (value !== "") values[key] = positive(value, key);
        if (Object.keys(values).length)
          order.measurements.push({
            id: id("m"),
            revisionNo: 1,
            actorId: a.id,
            time: stamp(),
            values,
          });
      }
      history(order, a, "Order Created", order.source + " request", {
        toStatus: order.status,
      });
      if (sale) reserve(d, a, order);
      if (input.handover) {
        requireRole(a, ["senior"]);
        if (!sale)
          throw new Error(
            "Only a counter fabric sale can be handed over immediately.",
          );
        recordPayment(order, a, {
          ...input.handover,
          kind: "Payment",
          amount: order.price,
        });
        if (balance(order) !== 0)
          throw new Error("Full payment is required for handover.");
        consume(d, a, order);
        setStage(order, a, "Collected", "Counter sale handed over.");
      }
      d.orders.push(order);
      return order;
    }),
  approve: ({ orderId, price, expectedDate, assignedTo }) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const o = getOrder(d, a, orderId);
      if (!canApprove(o))
        throw new Error(
          "This request is not ready for approval. Mailed garments must arrive first.",
        );
      if (!validDay(expectedDate) || expectedDate < today())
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
      reserve(d, a, o);
      setStage(
        o,
        a,
        "Queued",
        `Agreed ${o.price}; expected ${expectedDate}; assigned to ${staff.name}.`,
        "Request Approved",
        { priorDate: null, newDate: expectedDate },
      );
      return o;
    }),
  transition: ({ orderId, status, reason }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      if (!allowedTransitions(o, a.role).includes(status))
        throw new Error("This status change is not permitted.");
      const note = ["Cancelled", "On Hold"].includes(status)
        ? required(reason, "Reason")
        : status;
      if (status === "Collected" && balance(o) !== 0)
        throw new Error("Settle the outstanding balance before handover.");
      if (status === "Cancelled") release(d, a, o);
      if (status === "Cancelled") {
        for (const visit of o.fittings.filter(
          (f) => f.outcome === "Scheduled",
        )) {
          visit.outcome = "Cancelled";
          visit.recordedAt = stamp();
          visit.actorId = a.id;
        }
      }
      if (status === "Collected") consume(d, a, o);
      setStage(o, a, status, note);
      return o;
    }),
  revise: ({ orderId, expectedDate, price, assignedTo, reason }) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const o = getOrder(d, a, orderId);
      if (!o.expectedDate || isClosed(o) || o.type === "Fabric Sale")
        throw new Error(
          "Approve an active service order before revising its agreement.",
        );
      required(reason, "Revision reason");
      if (
        !validDay(expectedDate) ||
        (expectedDate !== o.expectedDate && expectedDate < today())
      )
        throw new Error("Enter an expected date today or later.");
      const previous = `${o.expectedDate}, ${o.price}, ${o.assignedTo}`;
      const priorDate = o.expectedDate;
      o.expectedDate = expectedDate;
      o.price = positive(price);
      if (o.price < netPaid(o.payments))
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
        { priorDate, newDate: expectedDate },
      );
      return o;
    }),
  note: ({ orderId, note }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      if (isClosed(o)) throw new Error("This order is closed.");
      history(o, a, "Work Note", required(note, "Note"));
      return o;
    }),
  measurements: ({ orderId, values }) =>
    transaction((d, a) => {
      requireRole(a, ["helper", "senior"]);
      const o = getOrder(d, a, orderId);
      if (isClosed(o) || o.type === "Fabric Sale")
        throw new Error("Measurements require an open service order.");
      const valid = {};
      for (const [k, v] of Object.entries(values))
        if (v !== "") valid[k] = positive(v, k);
      if (!Object.keys(valid).length)
        throw new Error("Enter at least one measurement.");
      o.measurements.push({
        id: id("m"),
        revisionNo: o.measurements.length + 1,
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
      if (!canSchedule(o))
        throw new Error(
          "Approve an active service job before scheduling a fitting.",
        );
      if (
        !validDay(date) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
        new Date(date + "T" + time) <= new Date()
      )
        throw new Error("Choose a valid future appointment date and time.");
      if (o.fittings.some((f) => f.outcome === "Scheduled"))
        throw new Error(
          "Record the current visit before scheduling another fitting.",
        );
      if (
        d.orders.some(
          (x) =>
            !isClosed(x) &&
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
        !["Approved", "Adjustments Required", "No Show"].includes(outcome)
      )
        throw new Error("Choose an unfinished fitting and a valid outcome.");
      f.outcome = outcome;
      f.notes =
        outcome === "No Show"
          ? notes?.trim() || "Customer did not attend."
          : required(notes, "Customer feedback");
      f.actorId = a.id;
      f.recordedAt = stamp();
      f.attendedAt = outcome === "No Show" ? null : f.recordedAt;
      const detail = outcome + ": " + f.notes;
      if (outcome === "Adjustments Required")
        setStage(o, a, outcome, detail, "Fitting Feedback");
      else history(o, a, "Fitting Feedback", detail);
      return o;
    }),
  payment: ({ orderId, idempotencyKey, ...entry }) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      const o = getOrder(d, a, orderId);
      if (!idempotencyKey) throw new Error("A transaction key is required.");
      rememberAction(d, idempotencyKey);
      recordPayment(o, a, entry);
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
        .map((h) => ({ time: h.time, action: h.toStatus || h.action })),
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
      if (o.trackingRevoked) throw new Error("This link is already revoked.");
      o.trackingRevoked = true;
      o.trackingRevokedAt = stamp();
      history(o, a, "Tracking Link Revoked");
      return o;
    }),
  findCustomers: (q, page) => {
    const d = readStore();
    requireRole(currentAccount(d), ["helper", "senior"]);
    return matchContacts(d.customers, q, page);
  },
  priorMeasurements: (id) => {
    const d = readStore(),
      actor = currentAccount(d);
    requireRole(actor, ["helper", "senior"]);
    return d.orders
      .filter(
        (o) =>
          o.customerId === id &&
          canReadOrder(actor, o) &&
          o.measurements.length,
      )
      .reverse()
      .map((o) => ({
        id: o.id,
        garment: o.garment,
        values: o.measurements.at(-1).values,
      }));
  },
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
      .map((account) => ({
        ...safeAccount(account),
        openOrders: d.orders
          .filter((o) => !isClosed(o) && o.assignedTo === account.id)
          .map((o) => o.id),
      }));
  },
  saveStaff: (input) =>
    transaction((d, a) => {
      requireRole(a, ["senior"]);
      if (!["helper", "senior"].includes(input.role))
        throw new Error("Choose a valid staff role.");
      let account = d.accounts.find((x) => x.id === input.id);
      if (input.id && (!account || account.role === "customer"))
        throw new Error("Choose a staff account.");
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
          active: input.active !== false,
        };
        d.accounts.push(account);
      }
      (account.accessHistory ??= []).push({
        actorId: a.id,
        time: stamp(),
        role: account.role,
        active: account.active,
      });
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
      rememberAction(d, input.idempotencyKey);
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
        archived: false,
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
      if (input.archived != null) f.archived = Boolean(input.archived);
      for (const field of ["name", "material", "color", "description"]) {
        if (input[field] != null) f[field] = required(input[field], field);
      }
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
      fabrics: d.fabrics
        .filter((f) => !f.archived)
        .map((f) => ({ ...f, ...stockFor(d.movements, f.id) })),
    };
  },
  reset: () => {
    requireRole(currentAccount(), ["senior"]);
    writeStore(createSeedData());
    return true;
  },
};
