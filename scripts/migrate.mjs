import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const hosted =
  Boolean(process.env.CURSOR_APP_ID?.trim()) ||
  process.env.VERCEL === "1" ||
  Boolean(process.env.RAILWAY_ENVIRONMENT) ||
  Boolean(process.env.FLY_APP_NAME) ||
  Boolean(process.env.RENDER);
const needsSsl =
  process.env.VERCEL === "1" ||
  Boolean(process.env.RAILWAY_ENVIRONMENT) ||
  Boolean(process.env.FLY_APP_NAME) ||
  Boolean(process.env.RENDER);
if (url === "") {
  if (hosted) {
    console.error("migrate: DATABASE_URL is required on a hosted app");
    process.exit(1);
  }
  console.log("migrate: nothing to do");
  process.exit(0);
}
if (files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}
const connectionString = process.env.DATABASE_URL_UNPOOLED?.trim() || url;
const client = new pg.Client({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: true } : undefined,
});
// Two deploys can get here at once, so they take turns. The lock is let go when the transaction ends. One held any
// longer can get stuck on a shared connection and make the next deploy fail.
async function turn(work) {
  await client.query("begin");
  try {
    await client.query("set local lock_timeout = '60s'");
    await client.query("select pg_advisory_xact_lock(7272741)");
    await work();
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}
await client.connect();
try {
  // Most deploys have nothing new here, and those don't need to wait for anybody.
  const { rows } = await client.query("select to_regclass('schema_migrations') is not null as made");
  if (!rows[0].made) {
    await turn(() =>
      client.query(
        "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
      ),
    );
  }
  const done = new Set(
    (await client.query("select name from schema_migrations")).rows.map((r) => r.name),
  );
  for (const file of files.filter((f) => !done.has(f))) {
    await turn(async () => {
      // The other deploy may have done this one while we waited.
      const { rowCount } = await client.query("select 1 from schema_migrations where name = $1", [file]);
      if (rowCount) return;
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      console.log(`migrate: applied ${file}`);
    });
  }
} finally {
  await client.end();
}
