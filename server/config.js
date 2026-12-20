import dotenv from "dotenv";
import { z } from "zod";
dotenv.config({ quiet: true });

export function configuration(env = process.env) {
  const port = z.coerce.number().int().min(1).max(65535);
  const database = z.string().regex(/^[a-zA-Z0-9_]{1,64}$/);
  const config = z
    .object({
      PORT: port.default(3000),
      DB_HOST: z.string().min(1).default("127.0.0.1"),
      DB_SSL_CA: z.string().min(1).optional(),
      DB_PORT: port.default(3306),
      DB_USER: z.string().min(1),
      DB_PASSWORD: z.string().min(1),
      DB_NAME: database.default("good_fit"),
      DB_TEST_NAME: database.optional(),
      SESSION_SECRET: z.string().min(32),
      TRACKING_SECRET: z.string().min(32),
      APP_ORIGIN: z.url().optional(),
      NODE_ENV: z.string().default("development"),
    })
    .safeParse(env);
  if (!config.success)
    throw new Error(
      "Check the following .env settings: " +
        config.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  const c = config.data;
  if (c.SESSION_SECRET === c.TRACKING_SECRET)
    throw new Error("Use different session and tracking secrets.");
  return c;
}
