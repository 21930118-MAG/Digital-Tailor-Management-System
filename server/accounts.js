import { randomUUID } from "node:crypto";
import { z } from "zod";
import { one, query } from "./db/pool.js";
import { hashPassword, verifyPassword } from "./security.js";
import { check, id, optionalText, textField } from "./common.js";

const email = z.string().trim().max(254).email().toLowerCase();
const name = textField(150);
const password = z.string().min(8).max(128);
export const contact = z
  .object({
    name,
    email: email.or(z.literal("")).default(""),
    phone: z
      .string()
      .trim()
      .max(40)
      .refine(
        (s) =>
          !s ||
          (/^\+?[\d\s().-]+$/.test(s) && s.replace(/\D/g, "").length >= 6),
        "Invalid phone number.",
      )
      .default(""),
    notes: optionalText,
  })
  .refine((c) => c.email || c.phone, "Enter an email address or phone number.");

export async function addContact(db, input) {
  const data = contact.parse(input);
  const key = randomUUID();
  await query(
    db,
    "INSERT INTO customers (customer_id,name,email,phone,notes) VALUES (?,?,?,?,?)",
    [key, data.name, data.email, data.phone, data.notes],
  );
  return { id: key, ...data };
}

const columns =
  "account_id AS id,customer_id AS customerId,name,email,role,is_active AS active";
function accountView(row) {
  if (!row) return null;
  return {
    id: row.id,
    customerId: row.customerId,
    name: row.name,
    email: row.email,
    role: row.role,
    active: Boolean(row.active),
  };
}
export async function sessionAccount(db, session, lock = false) {
  if (!session?.accountId || session.expires <= Date.now()) return null;
  const row = await one(
    db,
    "SELECT " +
      columns +
      " FROM user_accounts WHERE account_id=? AND session_version=? AND is_active=1" +
      (lock ? " FOR SHARE" : ""),
    [session.accountId, session.version],
  );
  return accountView(row);
}
export async function authenticate(db, input, register) {
  let row;
  if (register) {
    const data = z
      .object({ name, email, password, phone: z.string().optional() })
      .parse(input);
    const customer = await addContact(db, data);
    const key = randomUUID();
    await query(
      db,
      "INSERT INTO user_accounts (account_id,customer_id,name,email,password_hash,role) VALUES (?,?,?,?,?,'customer')",
      [
        key,
        customer.id,
        data.name,
        data.email,
        await hashPassword(data.password),
      ],
    );
    row = {
      id: key,
      customerId: customer.id,
      name: data.name,
      email: data.email,
      role: "customer",
      active: true,
      version: 1,
    };
  } else {
    const data = z
      .object({ email, password: z.string().min(1).max(128) })
      .parse(input);
    row = await one(
      db,
      "SELECT " +
        columns +
        ",password_hash,session_version AS version FROM user_accounts WHERE email=?",
      [data.email],
    );
    const valid = await verifyPassword(data.password, row?.password_hash);
    check(
      valid && row?.active,
      "Email or password is incorrect, or this account is inactive.",
      401,
    );
  }
  return {
    account: accountView(row),
    session: {
      accountId: row.id,
      version: row.version,
      expires: Date.now() + 8 * 3600000,
    },
  };
}
export async function logout(db, session) {
  if (session?.accountId)
    await query(
      db,
      "UPDATE user_accounts SET session_version=session_version+1 WHERE account_id=? AND session_version=?",
      [session.accountId, session.version],
    );
  return null;
}

export async function staff(db) {
  const users = await query(
    db,
    "SELECT " +
      columns +
      " FROM user_accounts WHERE role IN ('helper','senior') ORDER BY name",
  );
  const work = await query(
    db,
    "SELECT assigned_account_id,order_reference FROM orders WHERE status NOT IN ('cancelled','collected') AND assigned_account_id IS NOT NULL",
  );
  return users.map((user) => ({
    ...accountView(user),
    openOrders: work
      .filter((o) => o.assigned_account_id === user.id)
      .map((o) => o.order_reference),
  }));
}
const role = z.enum(["senior", "helper"]);
export async function saveStaff(db, input, actor) {
  const data = input.id
    ? z.object({ id, role, active: z.boolean() }).parse(input)
    : z
        .object({
          name,
          email,
          password,
          role,
          active: z.boolean().default(true),
        })
        .parse(input);
  let key;
  if (data.id) {
    key = data.id;
    // Serialize changes to senior privileges before counting remaining admins.
    const members = await query(
      db,
      "SELECT account_id,role,is_active FROM user_accounts WHERE role IN ('helper','senior') ORDER BY account_id FOR UPDATE",
    );
    const target = members.find((u) => u.account_id === key);
    check(target, "Staff account not found.", 404);
    check(
      members.some(
        (u) => u.account_id === actor.id && u.role === "senior" && u.is_active,
      ),
      "Access denied.",
      403,
    );
    check(
      (data.role === "senior" && data.active) ||
        members.some(
          (u) => u.account_id !== key && u.role === "senior" && u.is_active,
        ),
      "The final active senior must remain active.",
      409,
    );
    if (target.role !== data.role || Boolean(target.is_active) !== data.active)
      await query(
        db,
        "UPDATE user_accounts SET role=?,is_active=?,session_version=session_version+1 WHERE account_id=?",
        [data.role, data.active, key],
      );
  } else {
    key = randomUUID();
    await query(
      db,
      "INSERT INTO user_accounts (account_id,name,email,password_hash,role,is_active) VALUES (?,?,?,?,?,?)",
      [
        key,
        data.name,
        data.email,
        await hashPassword(data.password),
        data.role,
        data.active,
      ],
    );
  }
  return accountView(
    await one(
      db,
      "SELECT " + columns + " FROM user_accounts WHERE account_id=?",
      [key],
    ),
  );
}
