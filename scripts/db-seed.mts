import { createDb } from "../src/server/db/client";
import { seed } from "../src/server/db/seed";

// Seeds the database named by DATABASE_URL (load your env first; never point it at production by accident).
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const { db, pool } = createDb(url);
try {
  await seed(db);
  console.log("seed complete");
} finally {
  await pool.end();
}
