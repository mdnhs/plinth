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
    expect(status).toEqual({
      key: `${PREFIX}status`,
      configured: true,
      updatedAt: expect.any(Date),
    });
    expect(JSON.stringify(await secretStatus(deps))).not.toContain("super-secret-value");
    expect(Object.keys(status as object).sort()).toEqual(["configured", "key", "updatedAt"]);
    for (const entry of await secretStatus(deps)) {
      expect(Object.keys(entry).sort()).toEqual(["configured", "key", "updatedAt"]);
      expect(entry.configured).toBe(true);
      expect(entry.updatedAt).toBeInstanceOf(Date);
    }
    // Stored shape: only ciphertext/iv/salt bytes, never the plaintext, and readSecret returns just the string.
    const [row] = await db
      .select()
      .from(secret)
      .where(eq(secret.key, `${PREFIX}status`));
    expect(
      Buffer.concat([row!.ciphertext, row!.iv, row!.salt]).includes(
        Buffer.from("super-secret-value"),
      ),
    ).toBe(false);
    expect(await readSecret(`${PREFIX}status`, deps)).toBe("super-secret-value");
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

  it("[PLT-013] bytes copied from one key's row to another key's row are undecryptable", async () => {
    const a = `${PREFIX}swap-a`;
    const b = `${PREFIX}swap-b`;
    await saveSecret(a, "value-a", deps);
    await saveSecret(b, "value-b", deps);
    const [rowA] = await db.select().from(secret).where(eq(secret.key, a));
    await db
      .update(secret)
      .set({ ciphertext: rowA!.ciphertext, iv: rowA!.iv, salt: rowA!.salt })
      .where(eq(secret.key, b));
    await expect(readSecret(b, deps)).rejects.toBeInstanceOf(ReenterRequiredError);
    expect(await readSecret(a, deps)).toBe("value-a");
  });

  it("[PLT-013] a missing row reads as null (not configured), distinct from undecryptable", async () => {
    expect(await readSecret(`${PREFIX}never-saved`, deps)).toBeNull();
  });
});
