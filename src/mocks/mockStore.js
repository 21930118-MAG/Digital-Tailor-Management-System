import { createSeedData } from "./seedData.js";
import { storage } from "../utils/storage.js";
export const STORE_KEY = "the-good-fit-demo-v1";
export const SESSION_KEY = "the-good-fit-session-v1";
export function readStore() {
  const raw = storage.getItem(STORE_KEY);
  if (raw) return JSON.parse(raw);
  const data = createSeedData();
  writeStore(data);
  return data;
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
