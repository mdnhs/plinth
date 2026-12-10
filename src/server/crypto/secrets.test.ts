import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, ReenterRequiredError } from "./secrets";

const keySource = () => "k".repeat(40);

describe("secrets crypto", () => {
  it("[PLT-012] round trips and produces a different ciphertext per call", async () => {
    const a = await encryptSecret("k1", "hunter2", keySource);
    const b = await encryptSecret("k1", "hunter2", keySource);
    expect(await decryptSecret("k1", a, keySource)).toBe("hunter2");
    expect(a.ciphertext.equals(b.ciphertext)).toBe(false);
    expect(a.iv.equals(b.iv)).toBe(false);
    expect(a.salt.equals(b.salt)).toBe(false);
    expect(a.ciphertext.includes(Buffer.from("hunter2"))).toBe(false);
  });

  it("[PLT-013] a tampered ciphertext reports reenter_required", async () => {
    const record = await encryptSecret("k1", "value", keySource);
    record.ciphertext[0] = (record.ciphertext[0] ?? 0) ^ 1;
    await expect(decryptSecret("k1", record, keySource)).rejects.toBeInstanceOf(
      ReenterRequiredError,
    );
  });

  it("[PLT-013] a tampered iv or salt reports reenter_required", async () => {
    const a = await encryptSecret("k1", "value", keySource);
    a.iv[0] = (a.iv[0] ?? 0) ^ 1;
    await expect(decryptSecret("k1", a, keySource)).rejects.toBeInstanceOf(ReenterRequiredError);
    const b = await encryptSecret("k1", "value", keySource);
    b.salt[0] = (b.salt[0] ?? 0) ^ 1;
    await expect(decryptSecret("k1", b, keySource)).rejects.toBeInstanceOf(ReenterRequiredError);
  });

  it("[PLT-013] a wrong BETTER_AUTH_SECRET reports reenter_required", async () => {
    const record = await encryptSecret("k1", "value", keySource);
    await expect(decryptSecret("k1", record, () => "z".repeat(40))).rejects.toMatchObject({
      name: "ReenterRequiredError",
      code: "reenter_required",
    });
  });

  it("[PLT-013] an empty or malformed record reports reenter_required", async () => {
    const empty = { ciphertext: Buffer.alloc(0), iv: Buffer.alloc(0), salt: Buffer.alloc(0) };
    await expect(decryptSecret("k1", empty, keySource)).rejects.toBeInstanceOf(
      ReenterRequiredError,
    );
  });

  it("[PLT-013] a record moved to another key name reports reenter_required (AAD binds the key)", async () => {
    const record = await encryptSecret("a", "value", keySource);
    await expect(decryptSecret("b", record, keySource)).rejects.toBeInstanceOf(
      ReenterRequiredError,
    );
  });

  it("[PLT-013] a missing or broken key source is a config error, not reenter_required", async () => {
    const record = await encryptSecret("a", "value", keySource);
    const broken = () => {
      throw new Error("BETTER_AUTH_SECRET is not set");
    };
    const error = await decryptSecret("a", record, broken).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(ReenterRequiredError);
    await expect(encryptSecret("a", "v", broken)).rejects.not.toBeInstanceOf(ReenterRequiredError);
  });
});
