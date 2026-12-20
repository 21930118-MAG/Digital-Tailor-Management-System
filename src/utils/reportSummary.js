import { balance, calendarDay, netPaid, round, today } from "./formatters.js";
import { isClosed } from "./orderRules.js";

// Job totals follow intake dates. Money received follows transaction dates,
// including payments on older orders. Stock alerts always show current stock.
export function reportSummary(data, filters, day = today()) {
  const { from, to, type, source, status } = filters;
  const inPeriod = (value) => {
    const date = value.length === 10 ? value : calendarDay(value);
    return (!from || date >= from) && (!to || date <= to);
  };
  const matching = (data?.orders || []).filter(
    (o) =>
      (!type || o.type === type) &&
      (!source || o.source === source) &&
      (!status || o.status === status),
  );
  const ids = new Set(matching.map((o) => o.id));
  const orders = matching.filter((o) => inPeriod(o.createdAt));
  const active = orders.filter((o) => !isClosed(o));
  const receipts = (data?.receipts || []).filter(
    (p) => ids.has(p.orderId) && inPeriod(p.time),
  );
  const upcoming = active
    .flatMap((o) =>
      o.fittings
        .filter((f) => f.outcome === "Scheduled" && f.date >= day)
        .map((f) => ({ ...f, orderId: o.id })),
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return {
    orders,
    active,
    upcoming,
    receipts,
    received: netPaid(receipts),
    overdue: active.filter((o) => o.expectedDate && o.expectedDate < day),
    pickups: active.filter((o) => o.status === "Ready For Collection"),
    outstanding: round(active.reduce((sum, o) => sum + (balance(o) || 0), 0)),
    low: (data?.fabrics || []).filter(
      (f) => !f.archived && f.available <= f.threshold,
    ),
  };
}
