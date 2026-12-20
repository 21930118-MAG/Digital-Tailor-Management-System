import { z } from "zod";
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function check(condition, message, status = 400) {
  if (!condition) throw new ApiError(status, message);
}
export const code = (value) =>
  value?.toLowerCase().replaceAll(" ", "_") ?? null;
export const label = (value) =>
  value
    ?.split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ") ?? null;
export const timestamp = (value) =>
  value ? value.replace(" ", "T") + "Z" : null;
export const sqlTime = (value) =>
  new Date(value).toISOString().slice(0, 23).replace("T", " ");
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const textField = (length = 4000) =>
  z.string().trim().min(1).max(length);
export const optionalText = z.string().trim().max(4000).default("");
export const requestKey = z.string().regex(/^[a-zA-Z0-9_:-]{1,100}$/);
export const decimal = z
  .union([z.string(), z.number()])
  .refine(
    (v) => /^-?\d{1,8}(\.\d{1,2})?$/.test(String(v)),
    "Use at most two decimals.",
  )
  .transform(Number);
export const positive = decimal.refine(
  (n) => n > 0,
  "Enter a positive amount.",
);
export const cents = (value) => Math.round(Number(value) * 100);
export const localImage = z
  .string()
  .regex(/^\/images\/[\w-]+\.(jpg|jpeg|webp|png)$/)
  .max(255);
export const staffRoles = ["helper", "senior"];
export const seniorOnly = ["senior"];
export const allRoles = ["customer", ...staffRoles];
