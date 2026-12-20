import { randomUUID } from "node:crypto";
import { z } from "zod";
import { one, query } from "./db/pool.js";
import { hashPassword, verifyPassword } from "./security.js";
import { check, id, optionalText, textField } from "./common.js";

const email = z.string().trim().max(254).email().toLowerCase();
const name = textField(150);
const password = z.string().min(8).max(128);
const phone = z
  .string()
  .trim()
  .max(40)
  .refine(
    (s) =>
      !s || (/^\+?[\d\s().-]+$/.test(s) && s.replace(/\D/g, "").length >= 6),
    "Invalid phone number.",
  );
export const contact = z
  .object({
    name,
    email: email.or(z.literal("")).default(""),
    phone: phone.default(""),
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

// Only the signed-in owner sees private profile fields in account responses.
export async function ownProfile(db, account) {
  if (!account) return null;
  const row = await one(
    db,
    `SELECT COALESCE(c.phone,a.staff_phone) AS phone,a.avatar
    FROM user_accounts a LEFT JOIN customers c ON c.customer_id=a.customer_id
    WHERE a.account_id=?`,
    [account.id],
  );
  return {
    ...accountView(account),
    phone: row.phone,
    avatar: row.avatar
      ? "data:image/jpeg;base64," + row.avatar.toString("base64")
      : null,
  };
}

const currentPassword = z.string().min(1).max(128);
const photo = z
  .string()
  .max(90000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/)
  .transform((value) => Buffer.from(value.split(",")[1], "base64"))
  .refine(
    (bytes) =>
      bytes.length > 4 &&
      bytes[0] === 255 &&
      bytes[1] === 216 &&
      bytes.at(-2) === 255 &&
      bytes.at(-1) === 217,
    "Use a JPEG profile photo.",
  );
const profileInput = z
  .object({
    name,
    email,
    phone,
    avatar: photo.nullable().optional(),
    currentPassword: z.string().max(128).optional(),
  })
  .strict();
const passwordInput = z
  .object({ currentPassword, newPassword: password })
  .strict();

export async function changeAccount(db, session, input, changingPassword) {
  check(
    session?.accountId && session.expires > Date.now(),
    "Sign in to continue.",
    401,
  );
  const row = await one(
    db,
    "SELECT " +
      columns +
      ",password_hash FROM user_accounts WHERE account_id=? AND session_version=? AND is_active=1 FOR UPDATE",
    [session.accountId, session.version],
  );
  check(row, "Sign in to continue.", 401);
  const data = (changingPassword ? passwordInput : profileInput).parse(input);
  const credentialsChanged = changingPassword || data.email !== row.email;
  if (credentialsChanged) {
    check(
      data.currentPassword &&
        (await verifyPassword(data.currentPassword, row.password_hash)),
      "The current password is incorrect.",
      403,
    );
  }
  if (changingPassword) {
    check(
      data.newPassword !== data.currentPassword,
      "Choose a different password.",
    );
    await query(
      db,
      "UPDATE user_accounts SET password_hash=?,session_version=session_version+1 WHERE account_id=?",
      [await hashPassword(data.newPassword), row.id],
    );
  } else {
    const duplicate =
      credentialsChanged &&
      (await one(
        db,
        "SELECT account_id FROM user_accounts WHERE email=? AND account_id<>?",
        [data.email, row.id],
      ));
    check(!duplicate, "This email is already in use.", 409);
    await query(
      db,
      `UPDATE user_accounts SET name=?,email=?,staff_phone=?,
        avatar=IF(?, ?, avatar),session_version=session_version+? WHERE account_id=?`,
      [
        data.name,
        data.email,
        row.customerId ? "" : data.phone,
        data.avatar !== undefined,
        data.avatar ?? null,
        Number(credentialsChanged),
        row.id,
      ],
    );
    // Customers may have a distinct original contact email. Keep it until the login email changes.
    if (row.customerId)
      await query(
        db,
        "UPDATE customers SET name=?,phone=?,email=IF(?,?,email) WHERE customer_id=?",
        [data.name, data.phone, credentialsChanged, data.email, row.customerId],
      );
    row.name = data.name;
    row.email = data.email;
  }
  return {
    account: await ownProfile(db, row),
    session: {
      accountId: row.id,
      expires: session.expires,
      version: session.version + Number(credentialsChanged),
    },
  };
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
    account: await ownProfile(db, row),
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
