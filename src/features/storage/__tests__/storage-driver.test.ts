import { afterEach, describe, expect, it, vi } from "vitest";
import type { SiteSettings } from "@/features/site-settings";
import { ReenterRequiredError } from "@/server/crypto/secrets";
import { StorageNotConfiguredError, buildCorsRule, createR2Driver, getStorage } from "..";
import { createFakeStorage } from "../testing";
import { originalUploadKeySchema, uploadKeySchema } from "@/shared/lib/upload-key";
import {
  MAX_SVG_UPLOAD_BYTES,
  MAX_UPLOAD_BYTES,
  allowedContentTypes,
  generateKey,
  presignBodySchema,
} from "../api/storage-routes";
import { mapR2Error } from "../server/r2-driver";

const SECRET = "SUPER-secret-access-key-0123456789abcdef";
const config = {
  accountId: "0123456789abcdef0123456789abcdef",
  bucket: "media",
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: SECRET,
  publicBaseUrl: "https://cdn.example.com/",
};
const settings = (storage: Partial<SiteSettings["storage"]> = {}): SiteSettings => ({
  mode: "system",
  accent: "green",
  title: "t",
  description: "",
  contactEmail: null,
  storage: {
    accountId: config.accountId,
    bucket: config.bucket,
    accessKeyId: config.accessKeyId,
    publicBaseUrl: "https://cdn.example.com",
    ...storage,
  },
  storageCheck: { ok: null, reason: null },
  seo: {
    metaTitle: null,
    ogImageKey: null,
    titleTemplate: null,
    indexingEnabled: true,
    sitemapEnabled: true,
    structuredDataEnabled: true,
    canonicalEnabled: true,
  },
  github: { username: null },
  version: 1,
  updatedAt: new Date(0),
});

const logs: string[] = [];
const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
  vi.spyOn(console, m).mockImplementation((...a) => void logs.push(a.map(String).join(" "))),
);
afterEach(() => {
  logs.length = 0;
  spies.forEach((s) => s.mockClear());
});

class SdkError extends Error {
  constructor(
    name: string,
    message: string,
    public $metadata: { httpStatusCode?: number } = {},
  ) {
    super(message);
    this.name = name;
  }
}
const failing = (error: unknown) => ({ send: vi.fn().mockRejectedValue(error) });

describe("storage driver", () => {
  it("[MED-001] the fake driver implements the full StorageDriver contract", async () => {
    const fake = createFakeStorage();
    const body = new Uint8Array([1, 2, 3]);
    await fake.put("uploads/2026/a.png", body, "image/png");
    expect(await fake.get("uploads/2026/a.png")).toEqual({ body, contentType: "image/png" });
    await fake.delete("uploads/2026/a.png");
    expect(await fake.get("uploads/2026/a.png")).toBeNull();
    const presigned = await fake.presignPut({
      key: "k.png",
      contentType: "image/png",
      maxBytes: 5,
    });
    expect(presigned.url).toContain("k.png");
    expect(presigned.headers).toEqual({ "Content-Type": "image/png" });
    expect(fake.publicUrl("k.png")).toContain("k.png");
    expect(await fake.test()).toEqual({ ok: true });
  });

  it("[MED-001] the R2 driver presigns a PUT for the key with expiry, content type and the declared length", async () => {
    const driver = createR2Driver({ ...config, expiresIn: 300 });
    const { url, headers } = await driver.presignPut({
      key: "uploads/2026/abc.png",
      contentType: "image/png",
      maxBytes: 1234,
    });
    const parsed = new URL(url);
    expect(parsed.hostname).toBe(`media.${config.accountId}.r2.cloudflarestorage.com`);
    expect(parsed.pathname).toBe("/uploads/2026/abc.png");
    expect(parsed.searchParams.get("X-Amz-Expires")).toBe("300");
    expect(parsed.searchParams.get("x-id")).toBe("PutObject");
    expect(url).not.toContain("checksum");
    const signed = parsed.searchParams.get("X-Amz-SignedHeaders") ?? "";
    expect(signed).toContain("content-type");
    expect(signed).toContain("content-length");
    expect(headers).toEqual({ "Content-Type": "image/png" });
    expect(url).not.toContain(SECRET);
    expect(driver.publicUrl("uploads/2026/abc.png")).toBe(
      "https://cdn.example.com/uploads/2026/abc.png",
    );
  });

  it("[MED-002] getStorage builds a driver when settings and the secret are complete", async () => {
    const driver = await getStorage({
      getSettings: async () => settings(),
      readSecret: async (key) => (key === "storage.r2.secretAccessKey" ? SECRET : null),
    });
    expect(driver.publicUrl("a.png")).toBe("https://cdn.example.com/a.png");
  });

  it.each([
    ["account id", { accountId: null }, SECRET],
    ["bucket", { bucket: null }, SECRET],
    ["access key id", { accessKeyId: null }, SECRET],
    ["public url", { publicBaseUrl: null }, SECRET],
    ["secret", {}, null],
  ])(
    "[MED-002] a missing %s throws StorageNotConfiguredError without leaking the secret",
    async (_n, patch, secret) => {
      const read = vi.fn(async () => secret);
      const error = await getStorage({
        getSettings: async () => settings(patch),
        readSecret: read,
      }).catch((e) => e);
      expect(error).toBeInstanceOf(StorageNotConfiguredError);
      expect(`${error.message}${error.stack}${logs.join("")}`).not.toContain(SECRET);
    },
  );

  it.each([
    [
      "wrong key id",
      new SdkError("InvalidAccessKeyId", `bad ${SECRET}`, { httpStatusCode: 403 }),
      "bad_credentials",
    ],
    [
      "bad signature",
      new SdkError("SignatureDoesNotMatch", SECRET, { httpStatusCode: 403 }),
      "bad_credentials",
    ],
    ["no bucket", new SdkError("NotFound", SECRET, { httpStatusCode: 404 }), "bucket_not_found"],
    ["NoSuchBucket", new SdkError("NoSuchBucket", SECRET), "bucket_not_found"],
    [
      "dns",
      Object.assign(new Error(`getaddrinfo ENOTFOUND ${SECRET}`), { code: "ENOTFOUND" }),
      "network",
    ],
    ["unknown", new Error(SECRET), "network"],
  ] as const)(
    "[MED-003] test() maps %s to %s, never throws and never leaks the secret",
    async (_n, error, reason) => {
      const driver = createR2Driver({ ...config, client: failing(error) });
      const result = await driver.test();
      expect(result).toEqual({ ok: false, reason });
      expect(JSON.stringify(result) + logs.join("")).not.toContain(SECRET);
      expect(mapR2Error(error)).toBe(reason);
    },
  );

  it("[MED-003] test() reports network on a request timeout", async () => {
    const timeout = Object.assign(new Error(`timed out ${SECRET}`), {
      name: "TimeoutError",
      code: "ETIMEDOUT",
    });
    const result = await createR2Driver({ ...config, client: failing(timeout) }).test();
    expect(result).toEqual({ ok: false, reason: "network" });
    expect(JSON.stringify(result) + logs.join("")).not.toContain(SECRET);
  });

  it("[MED-002] an unreadable stored secret maps to not configured with a re-enter message", async () => {
    const error = await getStorage({
      getSettings: async () => settings(),
      readSecret: async () => {
        throw new ReenterRequiredError();
      },
    }).catch((e) => e);
    expect(error).toBeInstanceOf(StorageNotConfiguredError);
    expect(error.message).toMatch(/enter the secret access key again/i);
  });

  it("[MED-003] test() returns ok when the bucket answers", async () => {
    const driver = createR2Driver({ ...config, client: { send: vi.fn().mockResolvedValue({}) } });
    expect(await driver.test()).toEqual({ ok: true });
  });

  it("[MED-004] the presign body accepts jpeg, png, webp and avif up to 10 MB and rejects the rest", () => {
    for (const contentType of ["image/jpeg", "image/png", "image/webp", "image/avif"])
      expect(presignBodySchema.safeParse({ contentType, size: MAX_UPLOAD_BYTES }).success).toBe(
        true,
      );
    for (const bad of [
      { contentType: "image/svg+xml", size: 10 },
      { contentType: "text/html", size: 10 },
      { contentType: "image/png", size: 0 },
      { contentType: "image/png", size: MAX_UPLOAD_BYTES + 1 },
      { contentType: "image/png", size: 1.5 },
      { contentType: "image/png", size: 10, key: "../etc/passwd" },
    ])
      expect(presignBodySchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
  });

  it("[EXP-010] the presign body accepts SVG only with the logo purpose and at most 1 MB", () => {
    expect(
      presignBodySchema.safeParse({ contentType: "image/svg+xml", size: MAX_SVG_UPLOAD_BYTES, purpose: "logo" })
        .success,
    ).toBe(true);
    expect(presignBodySchema.safeParse({ contentType: "image/png", size: 10, purpose: "logo" }).success).toBe(
      true,
    );
    for (const bad of [
      { contentType: "image/svg+xml", size: 10 },
      { contentType: "image/svg+xml", size: 10, purpose: "photo" },
      { contentType: "image/svg+xml", size: MAX_SVG_UPLOAD_BYTES + 1, purpose: "logo" },
      { contentType: "image/png", size: 10, purpose: "avatar" },
    ])
      expect(presignBodySchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    expect(generateKey("image/svg+xml", new Date("2026-05-01T00:00:00Z"))).toMatch(
      /^uploads\/2026\/[0-9a-f-]{36}\.svg$/,
    );
  });

  it("[MED-004] generated keys are uploads/<yyyy>/<uuid>.<ext> and unique", () => {
    const now = new Date("2026-05-01T00:00:00Z");
    const a = generateKey("image/webp", now);
    expect(a).toMatch(/^uploads\/2026\/[0-9a-f-]{36}\.webp$/);
    expect(generateKey("image/webp", now)).not.toBe(a);
    // Every generated key passes the shared strict key schemas used by profile and settings.
    for (const type of Object.keys(allowedContentTypes) as (keyof typeof allowedContentTypes)[]) {
      const key = generateKey(type, now);
      expect(originalUploadKeySchema.safeParse(key).success, key).toBe(true);
      expect(uploadKeySchema.safeParse(key).success, key).toBe(true);
    }
  });

  it("[MED-005] the CORS rule is derived from the site origin", () => {
    expect(buildCorsRule("https://plinth.example.com/some/path")).toEqual([
      {
        AllowedOrigins: ["https://plinth.example.com"],
        AllowedMethods: ["PUT"],
        AllowedHeaders: ["Content-Type"],
        ExposeHeaders: ["ETag"],
        MaxAgeSeconds: 3600,
      },
    ]);
  });

  // Manual: R2_LIVE_TEST=1 plus R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_URL of a
  // scratch bucket. Never run in CI or against the production bucket.
  it.skipIf(!process.env.R2_LIVE_TEST)(
    "[MED-006] live: round-trips an object through R2",
    async () => {
      const env = process.env;
      const driver = createR2Driver({
        accountId: env.R2_ACCOUNT_ID!,
        bucket: env.R2_BUCKET!,
        accessKeyId: env.R2_ACCESS_KEY_ID!,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY!,
        publicBaseUrl: env.R2_PUBLIC_URL ?? "https://example.invalid",
      });
      expect(await driver.test()).toEqual({ ok: true });
      const key = `uploads/live-test/${Date.now()}.png`;
      await driver.put(key, new Uint8Array([1, 2, 3]), "image/png");
      expect((await driver.get(key))?.body).toEqual(new Uint8Array([1, 2, 3]));
      await driver.delete(key);
      expect(await driver.get(key)).toBeNull();
    },
  );

  it("[MED-006] the in-memory fake keeps objects per instance and reports a configured test result", async () => {
    const a = createFakeStorage();
    const b = createFakeStorage({ testResult: { ok: false, reason: "bad_credentials" } });
    await a.put("x", new Uint8Array([9]), "image/png");
    expect(await b.get("x")).toBeNull();
    expect(await b.test()).toEqual({ ok: false, reason: "bad_credentials" });
  });
});
