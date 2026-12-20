import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";

export function createPool(config) {
  return mysql.createPool({
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    // MySQL's auto-generated local certificate has no hostname. Pin its private CA on loopback.
    ...(config.DB_SSL_CA
      ? {
          ssl: {
            ca: readFileSync(config.DB_SSL_CA),
            rejectUnauthorized: true,
            verifyIdentity: config.DB_HOST !== "127.0.0.1",
          },
        }
      : {}),
    charset: "utf8mb4",
    timezone: "Z",
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    connectionLimit: 10,
    queueLimit: 100,
    multipleStatements: false,
  });
}

export async function query(connection, sql, params = []) {
  const [result] = await connection.execute(sql, params);
  return result;
}
export async function one(connection, sql, params = []) {
  return (await query(connection, sql, params))[0];
}

// Mutations read the latest committed ledger after taking row locks.
// Multi-query reads share a single snapshot.
export async function transaction(pool, work, { write = true } = {}) {
  const db = await pool.getConnection();
  try {
    await db.query("SET time_zone = '+00:00'");
    await db.query(
      write
        ? "SET TRANSACTION ISOLATION LEVEL READ COMMITTED"
        : "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ",
    );
    await db.beginTransaction();
    const result = await work(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}
