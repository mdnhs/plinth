import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, ReenterRequiredError } from "./secrets";

const keySource = () => "k".repeat(40);

describe("secrets crypto", () => {
  it("[PLT-012] round trips and produces a different ciphertext per call", async () => {
    const a = await encryptSecret("hunter2", keySource);
    const b = await encryptSecret("hunter2", keySource);
    expect(await decryptSecret(a, keySource)).toBe("hunter2");
    expect(a.ciphertext.equals(b.ciphertext)).toBe(false);
    expect(a.iv.equals(b.iv)).toBe(false);
    expect(a.salt.equals(b.salt)).toBe(false);
    expect(a.ciphertext.includes(Buffer.from("hunter2"))).toBe(false);
  });

  it("[PLT-013] a tampered ciphertext reports reenter_required", async () => {
    const record = await encryptSecret("value", keySource);
    record.ciphertext[0] = (record.ciphertext[0] ?? 0) ^ 1;
    await expect(decryptSecret(record, keySource)).rejects.toBeInstanceOf(ReenterRequiredError);
  });

  it("[PLT-013] a tampered iv or salt reports reenter_required", async () => {
    const a = await encryptSecret("value", keySource);
    a.iv[0] = (a.iv[0] ?? 0) ^ 1;
    await expect(decryptSecret(a, keySource)).rejects.toBeInstanceOf(ReenterRequiredError);
    const b = await encryptSecret("value", keySource);
    b.salt[0] = (b.salt[0] ?? 0) ^ 1;
    await expect(decryptSecret(b, keySource)).rejects.toBeInstanceOf(ReenterRequiredError);
  });

  it("[PLT-013] a wrong BETTER_AUTH_SECRET reports reenter_required", async () => {
    const record = await encryptSecret("value", keySource);
    await expect(decryptSecret(record, () => "z".repeat(40))).rejects.toMatchObject({
      name: "ReenterRequiredError",
      code: "reenter_required",
    });
  });

  it("[PLT-013] an empty or malformed record reports reenter_required", async () => {
    const empty = { ciphertext: Buffer.alloc(0), iv: Buffer.alloc(0), salt: Buffer.alloc(0) };
    await expect(decryptSecret(empty, keySource)).rejects.toBeInstanceOf(ReenterRequiredError);
  });
});
