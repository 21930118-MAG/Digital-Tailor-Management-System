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
export const today = () => new Date().toISOString().slice(0, 10);
export const round = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;
export const balance = (order) =>
  order.price == null
    ? null
    : round(order.price - order.payments.reduce((sum, p) => sum + p.amount, 0));
