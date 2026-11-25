import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { getEnv } from "../env";

export type SecretRecord = { ciphertext: Buffer; iv: Buffer; salt: Buffer };

/** Where the encryption key material comes from; injectable so tests never depend on process env. */
export type KeySource = () => string;

const TAG_BYTES = 16;
const IV_BYTES = 12;
const SALT_BYTES = 16;
const INFO = "plinth:secret:v1";

/** The stored value cannot be decrypted (tampered, wrong BETTER_AUTH_SECRET, malformed): the owner must re-enter it. */
export class ReenterRequiredError extends Error {
  readonly code = "reenter_required";
  constructor() {
    super("reenter_required");
    this.name = "ReenterRequiredError";
  }
}

const defaultKeySource: KeySource = () => getEnv().BETTER_AUTH_SECRET;

function deriveKey(keySource: KeySource, salt: Buffer): Buffer {
  return Buffer.from(hkdfSync("sha256", keySource(), salt, INFO, 32));
}

/** AES-256-GCM with an HKDF-SHA256 key from the app secret and a random per-record salt and IV. */
export async function encryptSecret(
  plain: string,
  keySource: KeySource = defaultKeySource,
): Promise<SecretRecord> {
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(keySource, salt), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ciphertext: Buffer.concat([body, cipher.getAuthTag()]), iv, salt };
}

export async function decryptSecret(
  record: SecretRecord,
  keySource: KeySource = defaultKeySource,
): Promise<string> {
  try {
    const { ciphertext, iv, salt } = record;
    if (ciphertext.length < TAG_BYTES || iv.length !== IV_BYTES || salt.length === 0) {
      throw new Error("malformed");
    }
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(keySource, salt), iv);
    decipher.setAuthTag(ciphertext.subarray(ciphertext.length - TAG_BYTES));
    const body = ciphertext.subarray(0, ciphertext.length - TAG_BYTES);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    throw new ReenterRequiredError();
  }
}
