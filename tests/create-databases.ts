// Recreates the named test databases on a disposable server. Used by scripts/test-db.sh.
import pg from "pg";

const [server, ...names] = process.argv.slice(2);
const client = new pg.Client({ connectionString: `${server}/postgres` });
await client.connect();
for (const name of names) {
  if (!name.endsWith("_test")) throw new Error(`Not a test database: ${name}`);
  await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await client.query(`CREATE DATABASE "${name}"`);
}
await client.end();
