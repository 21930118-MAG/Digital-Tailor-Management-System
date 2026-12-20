import { configuration } from "./config.js";
import { createPool } from "./db/pool.js";
import { createApp } from "./app.js";

const config = configuration();
const pool = createPool(config);
try {
  await pool.query("SELECT account_id FROM user_accounts LIMIT 1");
  const server = createApp(pool, config).listen(
    config.PORT,
    "127.0.0.1",
    () => {
      console.log("The Good Fit is running at http://127.0.0.1:" + config.PORT);
    },
  );
  const close = () => server.close(() => pool.end());
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
} catch (error) {
  console.error(
    "Could not start the studio.",
    error.code || error.name,
    "Check MySQL, .env and npm run db:setup.",
  );
  await pool.end();
  process.exitCode = 1;
}
