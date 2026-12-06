import { test } from "@playwright/test";
import { Client } from "pg";

const LOCK_NAME = "plinth-e2e-shared-database";
// Waiting for every other database spec file is normal, so the hook gets far more than a test's timeout.
const WAIT_MS = 15 * 60_000;

// The lock this worker process holds right now, if any (a Playwright worker runs many spec files in turn).
let heldInThisWorker: { file: string } | undefined;

/**
 * Spec files that write to the shared Neon test branch (site_settings, profile, homepage_layout, the owner) run one
 * at a time across all workers and projects: `mode: "serial"` only orders tests inside one file. The lock is a
 * Postgres session advisory lock, so it needs the direct (non-pooler) host, and a crashed worker frees it by
 * disconnecting. Call `acquire` in the file's first beforeAll and `release` in its last afterAll.
 *
 * A file that never releases keeps the lock for the rest of its worker's life (the worker is reused for later
 * files), so every other database spec times out waiting. Two guards: a second `acquire` in the same worker while a
 * lock is still held fails at once, naming the file that leaked it (instead of waiting 15 minutes on itself), and
 * `db-lock.test.ts` checks that every spec using the lock releases it in an afterAll.
 */
export function e2eDbLock(testUrl: string | undefined) {
  let client: Client | undefined;
  return {
    async acquire() {
      if (!testUrl) return;
      const file = test.info().file;
      if (heldInThisWorker) {
        throw new Error(
          `e2e DB lock already held in this worker by ${heldInThisWorker.file}: that spec must call ` +
            "dbLock.release() in its last afterAll.",
        );
      }
      test.setTimeout(WAIT_MS);
      const url = new URL(testUrl);
      url.hostname = url.hostname.replace("-pooler", "");
      // Kept before the wait, so `release` (afterAll) also closes a connection whose wait timed out and that would
      // otherwise get the lock later and hold it with nobody to free it.
      client = new Client({ connectionString: url.toString(), keepAlive: true });
      await client.connect();
      await client.query("select pg_advisory_lock(hashtext($1))", [LOCK_NAME]);
      heldInThisWorker = { file };
    },
    async release() {
      const held = client;
      client = undefined;
      if (!held) return;
      heldInThisWorker = undefined;
      await held.end();
    },
  };
}
