export function requireRole(account, roles) {
  if (!account?.active || !roles.includes(account.role))
    throw new Error(
      "Access denied. This action is not available to your role.",
    );
}
export const isStaff = (account) =>
  ["helper", "senior"].includes(account?.role);
export function canReadOrder(account, order) {
  return (
    account?.active &&
    (account.role === "senior" ||
      (account.role === "helper" &&
        (order.assignedTo === account.id ||
          (!order.assignedTo &&
            order.createdBy === account.id &&
            ["Draft", "Awaiting Garment", "Garment Received"].includes(
              order.status,
            )))) ||
      (account.role === "customer" && account.customerId === order.customerId))
  );
}
export function requireOrder(account, order) {
  if (!order) throw new Error("Order not found.");
  if (!canReadOrder(account, order))
    throw new Error(
      "Access denied. This order belongs to another customer or tailor.",
    );
}
