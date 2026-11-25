import { eq, like } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { ReenterRequiredError } from "./crypto/secrets";
import { createDb } from "./db/client";
import { secret } from "./db/schema";
import { testDbNotReadyReason } from "./db/test-ready";
import { deleteSecret, readSecret, saveSecret, secretStatus } from "./secrets-store";

const testUrl = process.env.TEST_DATABASE_URL;
const notReady = await testDbNotReadyReason(testUrl);
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}. Run \`pnpm db:migrate:test\`.`;
  if (process.env.CI) {
    it("[PLT-014] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const PREFIX = "plt-secret-test-";
const keySource = () => "s".repeat(40);

describe.skipIf(Boolean(notReady))("secrets store on the test database", () => {
  const { db, pool } = createDb(testUrl as string);
  const deps = { db, keySource };
  afterAll(async () => {
    await db.delete(secret).where(like(secret.key, `${PREFIX}%`));
    await pool.end();
  });

  it("[PLT-014] status exposes only key, configured and updatedAt, never value or ciphertext", async () => {
    await saveSecret(`${PREFIX}status`, "super-secret-value", deps);
    const status = (await secretStatus(deps)).find((s) => s.key === `${PREFIX}status`);
    expect(status).toEqual({ key: `${PREFIX}status`, configured: true, updatedAt: expect.any(Date) });
    expect(JSON.stringify(await secretStatus(deps))).not.toContain("super-secret-value");
    expect(Object.keys(status as object).sort()).toEqual(["configured", "key", "updatedAt"]);
  });

  it("[PLT-012] saves encrypted, reads back, overwrites and deletes", async () => {
    const key = `${PREFIX}roundtrip`;
    expect(await readSecret(key, deps)).toBeNull();
    await saveSecret(key, "one", deps);
    const [row] = await db.select().from(secret).where(eq(secret.key, key));
    expect(row?.ciphertext.includes(Buffer.from("one"))).toBe(false);
    expect(await readSecret(key, deps)).toBe("one");
    await saveSecret(key, "two", deps);
    expect(await readSecret(key, deps)).toBe("two");
    await deleteSecret(key, deps);
    expect(await readSecret(key, deps)).toBeNull();
  });

  it("[PLT-013] an undecryptable stored value throws ReenterRequiredError", async () => {
    const key = `${PREFIX}wrongkey`;
    await saveSecret(key, "value", deps);
    await expect(readSecret(key, { db, keySource: () => "x".repeat(40) })).rejects.toBeInstanceOf(
      ReenterRequiredError,
    );
  });
});
