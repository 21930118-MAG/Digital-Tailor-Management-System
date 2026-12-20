export const pageSize = 6;
export function phoneDigits(value) {
  return /^[+()\d\s.-]+$/.test(value) ? value.replace(/\D/g, "") : "";
}
export function matchContacts(customers, keyword, page = 0) {
  const term = keyword.trim().toLowerCase();
  const digits = phoneDigits(term);
  const start = page * pageSize;
  const rows = customers
    .filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.email.toLowerCase().includes(term) ||
        (digits && phoneDigits(c.phone).includes(digits)),
    )
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return {
    items: rows
      .slice(start, start + pageSize)
      .map(({ id, name, email, phone }) => ({ id, name, email, phone })),
    more: rows.length > start + pageSize,
  };
}
