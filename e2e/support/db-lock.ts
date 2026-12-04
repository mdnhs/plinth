import { test } from "@playwright/test";
import { Client } from "pg";

const LOCK_NAME = "plinth-e2e-shared-database";
// Waiting for every other database spec file is normal, so the hook gets far more than a test's timeout.
const WAIT_MS = 15 * 60_000;

/**
 * Spec files that write to the shared Neon test branch (site_settings, profile, homepage_layout, the owner) run one
 * at a time across all workers and projects: `mode: "serial"` only orders tests inside one file. The lock is a
 * Postgres session advisory lock, so it needs the direct (non-pooler) host, and a crashed worker frees it by
 * disconnecting. Call `acquire` in the file's first beforeAll and `release` in its last afterAll.
 */
export function e2eDbLock(testUrl: string | undefined) {
  let client: Client | undefined;
  return {
    async acquire() {
      if (!testUrl) return;
      test.setTimeout(WAIT_MS);
      const url = new URL(testUrl);
      url.hostname = url.hostname.replace("-pooler", "");
      client = new Client({ connectionString: url.toString(), keepAlive: true });
      await client.connect();
      await client.query("select pg_advisory_lock(hashtext($1))", [LOCK_NAME]);
    },
    async release() {
      const held = client;
      client = undefined;
      await held?.end();
    },
  };
}
