// Exits 0 when the database in PROBE_DATABASE_URL has the site_settings table, else prints why and exits 1.
// Used by playwright.config.ts before it starts the production webServer, whose build prerenders / from that table.
import pg from "pg";

const url = process.env.PROBE_DATABASE_URL;
if (!url) {
  console.error("no database URL");
  process.exit(1);
}
const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000 });
try {
  await pool.query("select 1 from site_settings limit 1");
} catch (error) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  console.error(
    code === "42P01" ? 'relation "site_settings" does not exist' : "database unreachable",
  );
  process.exitCode = 1;
} finally {
  await pool.end().catch(() => {});
}
