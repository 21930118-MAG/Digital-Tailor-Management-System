import { round } from "./formatters.js";
export function stockFor(movements, fabricId) {
  const rows = movements.filter((m) => m.fabricId === fabricId);
  const physical = round(rows.reduce((s, m) => s + m.physicalChange, 0));
  const reserved = round(rows.reduce((s, m) => s + m.reservationChange, 0));
  return { physical, reserved, available: round(physical - reserved) };
}
export function validateStock(movements, fabricId) {
  const s = stockFor(movements, fabricId);
  if (s.physical < 0 || s.reserved < 0 || s.available < 0)
    throw new Error("Insufficient available fabric or invalid stock balance.");
  return s;
}
