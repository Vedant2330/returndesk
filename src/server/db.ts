import "server-only";
import { Pool, type PoolClient } from "pg";

let pool: Pool | undefined;
export function database() {
  if (!process.env.DATABASE_URL)
    throw Object.assign(new Error("Database unavailable"), {
      code: "DB_CONFIG",
    });
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 10000,
    });
    pool.on("error", () => console.error("Idle database connection lost"));
  }
  return pool;
}
export async function transaction<T>(
  work: (db: PoolClient) => Promise<T>,
  snapshot = false,
) {
  const db = await database().connect();
  let discard = false;
  try {
    await db.query(
      snapshot ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN",
    );
    await db.query("SET LOCAL lock_timeout='6s'");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await db.query("ROLLBACK");
    } catch {
      discard = true;
    }
    throw error;
  } finally {
    db.release(discard);
  }
}
