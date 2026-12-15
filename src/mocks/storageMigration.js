import { storage as appStorage } from "../utils/storage.js";
// Preserve the existing demo when a browser first opens the renamed app.
// Old keys are read only for this one-time migration.
export function migrateDemoStorage(storage = appStorage) {
  const marker = "the-good-fit-brand-migrated-v1";
  if (storage.getItem(marker)) return;
  const pairs = [
    ["atelier-demo-v1", "the-good-fit-demo-v1"],
    ["atelier-session-v1", "the-good-fit-session-v1"],
    ["atelier-cart-v1", "the-good-fit-cart-v1"],
  ];
  for (const [previous, current] of pairs) {
    if (storage.getItem(current) !== null) continue;
    let value = storage.getItem(previous);
    if (value === null) continue;
    if (current === "the-good-fit-demo-v1") {
      const data = JSON.parse(value);
      data.accounts = data.accounts.map((account) => ({
        ...account,
        email: account.email.replace(/@atelier\.demo$/, "@thegoodfit.demo"),
      }));
      value = JSON.stringify(data);
    }
    storage.setItem(current, value);
  }
  storage.setItem(marker, "true");
}
