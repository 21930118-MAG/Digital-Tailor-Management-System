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
  Draft: ["Submitted", "Cancelled"],
  Submitted: ["Queued", "Awaiting Garment", "Cancelled"],
  "Awaiting Garment": ["Garment Received", "Cancelled"],
  "Garment Received": ["Queued", "Cancelled"],
  Queued: ["In Progress", "On Hold", "Cancelled"],
  "In Progress": [
    "Ready For Fitting",
    "Ready For Collection",
    "On Hold",
    "Cancelled",
  ],
  "Ready For Fitting": [
    "Adjustments Required",
    "Ready For Collection",
    "On Hold",
    "Cancelled",
  ],
  "Adjustments Required": [
    "In Progress",
    "Ready For Fitting",
    "On Hold",
    "Cancelled",
  ],
  "Ready For Collection": ["Collected", "Cancelled"],
  "On Hold": ["Queued", "In Progress", "Cancelled"],
  Collected: [],
  Cancelled: [],
};
export const HELPER_TARGETS = [
  "Garment Received",
  "In Progress",
  "Ready For Fitting",
  "On Hold",
];
export function allowedTransitions(order, role) {
  let targets = TRANSITIONS[order.status] || [];
  if (order.type === "Fabric Sale")
    targets =
      order.status === "Submitted"
        ? ["Ready For Collection", "Cancelled"]
        : order.status === "Ready For Collection"
          ? ["Collected", "Cancelled"]
          : [];
  if (order.status === "Submitted" || order.status === "Garment Received")
    targets = targets.filter((s) => s !== "Queued"); // Approval has its own validated action.
  if (role === "helper")
    targets = targets.filter((s) => HELPER_TARGETS.includes(s));
  if (order.type === "Fabric Sale" && role !== "senior") return [];
  if (role === "customer") return [];
  return targets;
}
export const nextAction = (order) =>
  ({
    Draft: "Await senior review of the shop intake.",
    Submitted: "The senior tailor will review your request.",
    "Awaiting Garment": "Bring or mail your garment to the studio.",
    "Garment Received": "Your garment is awaiting inspection and approval.",
    Queued: "Your job is scheduled with your tailor.",
    "In Progress": "Your tailor is working on your garment.",
    "Ready For Fitting": "Visit the studio for your fitting appointment.",
    "Adjustments Required": "Your tailor will make the agreed adjustments.",
    "Ready For Collection": "Your order is ready. Collect it at the studio.",
    Collected: "Your order has been handed over. Thank you!",
    Cancelled: "This order has been cancelled.",
    "On Hold": "Please contact the studio about the next step.",
  })[order.status];
