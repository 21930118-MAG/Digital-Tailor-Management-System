export const money = (value) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    value || 0,
  );
export const date = (value) =>
  value
    ? new Date(
        value + (value.length === 10 ? "T12:00:00" : ""),
      ).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Pending Senior Review";
export const calendarDay = (value) => {
  const instant = new Date(value);
  return new Date(instant.getTime() - instant.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
export const today = () => calendarDay(Date.now());
export const round = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;
export const signedAmount = (entry) =>
  entry.kind === "Refund" ? -Math.abs(entry.amount) : entry.amount;
export const netPaid = (payments) =>
  round(payments.reduce((sum, p) => sum + signedAmount(p), 0));
export const balance = (order) =>
  order.price == null ? null : round(order.price - netPaid(order.payments));
// Multiply hundredths of metres by cents and round each line once.
export const lineTotal = ({ quantity, pricePerMetre }) =>
  Math.round(
    (Math.round(quantity * 100) * Math.round(pricePerMetre * 100)) / 100,
  ) / 100;
export const fabricTotal = (lines) =>
  round(lines.reduce((sum, line) => sum + lineTotal(line), 0));
