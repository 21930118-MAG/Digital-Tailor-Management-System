export function positive(value, label = "Amount") {
  const n = Number(value);
  if (
    !Number.isFinite(n) ||
    n <= 0 ||
    (Math.round(n * 100) !== n * 100 &&
      Math.abs(Math.round(n * 100) - n * 100) > 0.000001)
  )
    throw new Error(
      `${label} must be positive with at most two decimal places.`,
    );
  return n;
}
export function required(value, label) {
  if (!String(value || "").trim()) throw new Error(`${label} is required.`);
  return String(value).trim();
}
export function email(value) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    throw new Error("Enter a valid email address.");
  return value.toLowerCase().trim();
}
export function validDay(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(value);
  return (
    Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
  );
}
