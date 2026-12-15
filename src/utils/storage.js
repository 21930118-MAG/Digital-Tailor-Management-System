// Mirror values in memory so browser privacy restrictions or a full storage
// quota cannot interrupt an order transaction. Fallback lasts for this page.
export function createSafeStorage(
  getBrowserStorage = () => globalThis.localStorage,
) {
  const memory = new Map();
  let memoryOnly = false;
  function persistent() {
    const backend = getBrowserStorage();
    if (!backend) throw new Error("Browser storage is unavailable.");
    return backend;
  }
  return {
    getItem(key) {
      if (!memoryOnly) {
        try {
          const value = persistent().getItem(key);
          if (value === null) memory.delete(key);
          else memory.set(key, value);
          return value;
        } catch {
          memoryOnly = true;
        }
      }
      return memory.get(key) ?? null;
    },
    setItem(key, value) {
      memory.set(key, String(value));
      if (!memoryOnly) {
        try {
          persistent().setItem(key, String(value));
        } catch {
          memoryOnly = true;
        }
      }
    },
    removeItem(key) {
      memory.delete(key);
      if (!memoryOnly) {
        try {
          persistent().removeItem(key);
        } catch {
          memoryOnly = true;
        }
      }
    },
    isMemoryOnly: () => memoryOnly,
  };
}
export const storage = createSafeStorage();
