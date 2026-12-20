import {
  randomBytes,
  randomUUID,
  createHash,
  createHmac,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
import { query } from "./db/pool.js";

const derive = promisify(scrypt);
const options = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64, options);
  return ["scrypt", salt, key.toString("hex")].join("$");
}
export async function verifyPassword(password, encoded) {
  const [algorithm, salt, hex] = (encoded || "").split("$");
  const actual = await derive(password, salt || "no-account", 64, options);
  const expected = Buffer.from(hex || "", "hex");
  return (
    algorithm === "scrypt" &&
    expected.length === actual.length &&
    timingSafeEqual(actual, expected)
  );
}

// The link ID is random. Only an authenticated server holding the signing
// secret can reconstruct the URL for a later copy action.
export const tokenFor = (secret, linkId) =>
  createHmac("sha256", secret).update(linkId).digest("base64url");
export const tokenHash = (token) => createHash("sha256").update(token).digest();
export async function issueLink(db, orderId, secret) {
  const id = randomUUID();
  const token = tokenFor(secret, id);
  await query(
    db,
    "INSERT INTO tracking_links (tracking_link_id,order_id,token_hash,expires_at) VALUES (?,?,?,UTC_TIMESTAMP(3) + INTERVAL 365 DAY)",
    [id, orderId, tokenHash(token)],
  );
  return token;
}
