import { once } from "node:events";
import assert from "node:assert/strict";
import { configuration } from "../../server/config.js";
import { createPool, transaction, one } from "../../server/db/pool.js";
import { installSchema, isEmpty, seed, tables } from "../../server/db/setup.js";
import { createApp } from "../../server/app.js";

export async function withStudio(run) {
  const config = configuration();
  assert.notEqual(config.NODE_ENV, "production");
  const name = config.DB_TEST_NAME;
  assert.match(
    name || "",
    /_test$/,
    "Set DB_TEST_NAME to a dedicated empty database ending in _test.",
  );
  assert.notEqual(name.toLowerCase(), config.DB_NAME.toLowerCase());
  const pool = createPool({ ...config, DB_NAME: name });
  let server,
    lock,
    seeded = false;
  try {
    lock = await pool.getConnection();
    const row = await one(
      lock,
      "SELECT DATABASE() AS db,GET_LOCK(?,0) AS acquired",
      [name],
    );
    assert.equal(row.db.toLowerCase(), name.toLowerCase());
    assert.equal(Number(row.acquired), 1, "Another API test is in progress.");
    await installSchema(pool);
    assert.ok(await isEmpty(lock), "Tests require an empty database.");
    await transaction(pool, (db) => seed(db, config.TRACKING_SECRET));
    seeded = true;
    server = createApp(pool, { ...config, APP_ORIGIN: undefined }).listen(
      0,
      "127.0.0.1",
    );
    await once(server, "listening");
    await run("http://127.0.0.1:" + server.address().port, pool);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    try {
      if (seeded)
        await transaction(pool, async (db) => {
          for (const table of [...tables].reverse())
            await db.query("DELETE FROM " + table);
        });
    } finally {
      lock?.destroy();
      await pool.end();
    }
  }
}
