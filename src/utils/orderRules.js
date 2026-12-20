export const STATUSES = [
  "Draft",
  "Submitted",
  "Awaiting Garment",
  "Garment Received",
  "Queued",
  "In Progress",
  "Ready For Fitting",
  "Adjustments Required",
  "Ready For Collection",
  "Collected",
  "On Hold",
  "Cancelled",
];
export const TYPES = [
  "Custom Tailoring",
  "Repair Or Alteration",
  "Fabric Sale",
];
export const TRANSITIONS = {
  Draft: ["Submitted", "On Hold", "Cancelled"],
  Submitted: ["On Hold", "Cancelled"],
  "Awaiting Garment": ["Garment Received", "On Hold", "Cancelled"],
  "Garment Received": ["On Hold", "Cancelled"],
  Queued: ["In Progress", "On Hold", "Cancelled"],
  "In Progress": [
    "Ready For Fitting",
    "Ready For Collection",
    "On Hold",
    "Cancelled",
  ],
  "Ready For Fitting": ["Ready For Collection", "On Hold", "Cancelled"],
  "Adjustments Required": ["In Progress", "On Hold", "Cancelled"],
  "Ready For Collection": ["Collected", "Cancelled"],
  "On Hold": ["Cancelled"],
  Collected: [],
  Cancelled: [],
};
export const HELPER_TARGETS = [
  "Garment Received",
  "In Progress",
  "Ready For Fitting",
];
export const isClosed = (o) => ["Collected", "Cancelled"].includes(o.status);
export const canSchedule = (o) =>
  o.type !== "Fabric Sale" &&
  [
    "Queued",
    "In Progress",
    "Ready For Fitting",
    "Adjustments Required",
  ].includes(o.status);
export function fittingApproved(order) {
  const latest = order.fittings
    .filter((f) => f.outcome !== "Scheduled")
    .sort((a, b) =>
      (a.recordedAt || a.date).localeCompare(b.recordedAt || b.date),
    )
    .at(-1);
  return (
    latest?.outcome === "Approved" &&
    !order.fittings.some((f) => f.outcome === "Scheduled")
  );
}
export function canApprove(order) {
  return (
    order.type !== "Fabric Sale" &&
    ["Draft", "Submitted", "Garment Received"].includes(order.status) &&
    (order.intakeMethod !== "Mail" || order.status === "Garment Received")
  );
}
export function allowedTransitions(order, role) {
  if (!["helper", "senior"].includes(role)) return [];
  let targets = TRANSITIONS[order.status] || [];
  if (order.type === "Fabric Sale")
    return role === "senior" && order.status === "Ready For Collection"
      ? targets
      : [];
  if (order.status === "On Hold") {
    if (role !== "senior") return [];
    const prior = order.history.findLast(
      (h) => h.toStatus === "On Hold",
    )?.fromStatus;
    return TRANSITIONS[prior]?.includes("On Hold")
      ? [prior, "Cancelled"]
      : ["Cancelled"];
  }
  if (
    order.type === "Custom Tailoring" ||
    order.status === "Ready For Fitting" ||
    order.fittings.length
  ) {
    if (order.status !== "Ready For Fitting" || !fittingApproved(order))
      targets = targets.filter((s) => s !== "Ready For Collection");
  }
  if (role === "helper")
    targets = targets.filter((s) => HELPER_TARGETS.includes(s));
  return targets;
}
export const nextAction = (order) =>
  order.status === "Ready For Fitting" &&
  order.fittings.at(-1)?.outcome === "No Show"
    ? "Contact the studio to arrange another fitting."
    : order.status === "Ready For Fitting" && fittingApproved(order)
      ? "Your fitting is approved. The senior tailor will confirm collection."
      : {
          Draft: "Await senior review of the shop intake.",
          Submitted: "The senior tailor will review your request.",
          "Awaiting Garment": "Bring or mail your garment to the studio.",
          "Garment Received":
            "Your garment is awaiting inspection and approval.",
          Queued: "Your job is scheduled with your tailor.",
          "In Progress": "Your tailor is working on your garment.",
          "Ready For Fitting": "Visit the studio for your fitting appointment.",
          "Adjustments Required":
            "Your tailor will make the agreed adjustments.",
          "Ready For Collection":
            "Your order is ready. Collect it at the studio.",
          Collected: "Your order has been handed over. Thank you!",
          Cancelled:
            "This order has been cancelled. Contact the studio for help.",
          "On Hold": "Please contact the studio about the next step.",
        }[order.status];
