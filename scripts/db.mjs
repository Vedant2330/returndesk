import { readFile, readdir } from "node:fs/promises";
import { Client } from "pg";

const mode = process.argv[2];
const connectionString = process.env.DIRECT_DATABASE_URL;
if (!connectionString || !["migrate", "seed"].includes(mode))
  throw Error("Set DIRECT_DATABASE_URL and choose migrate or seed.");
const client = new Client({ connectionString, connectionTimeoutMillis: 15000 });
try {
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(172601)");
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations(name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  await client.query("LOCK TABLE schema_migrations IN EXCLUSIVE MODE");
  const seed = mode === "seed";
  const names = seed
    ? ["seed:demo-v1"]
    : (await readdir("db/migrations"))
        .filter((n) => /^\d+_.*\.sql$/.test(n))
        .sort();
  for (const name of names) {
    if (
      (
        await client.query("SELECT 1 FROM schema_migrations WHERE name=$1", [
          name,
        ])
      ).rowCount
    ) {
      console.log("Already applied", name);
      continue;
    }
    if (seed) {
      await client.query("LOCK TABLE requests IN SHARE ROW EXCLUSIVE MODE");
      if ((await client.query("SELECT 1 FROM requests LIMIT 1")).rowCount)
        throw Error("Use an empty database for demo data.");
    }
    await client.query(
      await readFile(seed ? "db/seed.sql" : "db/migrations/" + name, "utf8"),
    );
    await client.query("INSERT INTO schema_migrations(name) VALUES($1)", [
      name,
    ]);
    console.log("Applied", name);
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK").catch(() => {});
  console.error(
    error.message === "Use an empty database for demo data."
      ? error.message
      : "Database command failed. Check connection, migrations and permissions.",
    error.code ?? "",
    error.constraint ?? "",
  );
  process.exitCode = 1;
} finally {
  await client.end();
}
