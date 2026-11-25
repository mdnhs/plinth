import { eq } from "drizzle-orm";
import { decryptSecret, encryptSecret, type KeySource } from "./crypto/secrets";
import { getDb, type Db } from "./db/client";
import { secret } from "./db/schema";

/** Injectable collaborators; defaults are the process database and BETTER_AUTH_SECRET. */
export type SecretsDeps = { db?: Db; keySource?: KeySource };

export type SecretStatus = { key: string; configured: boolean; updatedAt: Date };

export async function saveSecret(key: string, plain: string, deps: SecretsDeps = {}): Promise<void> {
  const record = await encryptSecret(key, plain, deps.keySource);
  await (deps.db ?? getDb())
    .insert(secret)
    .values({ key, ...record })
    .onConflictDoUpdate({ target: secret.key, set: { ...record, updatedAt: new Date() } });
}

/** null when no record exists; throws ReenterRequiredError when the stored value cannot be decrypted. */
export async function readSecret(key: string, deps: SecretsDeps = {}): Promise<string | null> {
  const [row] = await (deps.db ?? getDb()).select().from(secret).where(eq(secret.key, key));
  if (!row) return null;
  return decryptSecret(key, row, deps.keySource);
}

/** Write-only view (PLT-014): never selects or returns the value or its ciphertext. */
export async function secretStatus(deps: SecretsDeps = {}): Promise<SecretStatus[]> {
  const rows = await (deps.db ?? getDb())
    .select({ key: secret.key, updatedAt: secret.updatedAt })
    .from(secret);
  return rows.map((row) => ({ key: row.key, configured: true, updatedAt: row.updatedAt }));
}

export async function deleteSecret(key: string, deps: SecretsDeps = {}): Promise<void> {
  await (deps.db ?? getDb()).delete(secret).where(eq(secret.key, key));
}
