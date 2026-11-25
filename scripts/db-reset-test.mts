import { resetTestDb } from "../src/server/db/test-helpers";

// Empties the app tables of the Neon `test` branch. Env comes from .env.test (see package.json).
await resetTestDb();
console.log("test database reset");
