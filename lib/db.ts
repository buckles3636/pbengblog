import "./env";
import pg from "pg";

const globalDb = globalThis as unknown as { pbPool?: pg.Pool };

export function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required; see .env.example");
  return (globalDb.pbPool ??= new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 8,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  }));
}

/** Runs `work` in one transaction: commits its result, or rolls back and rethrows. */
export async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
