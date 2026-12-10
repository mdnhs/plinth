import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { cookiesFrom, createTestOwner, signInTestOwner } from "@/features/auth/testing";
import { createFakeStorage } from "@/features/storage/testing";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

const revalidatedTags: string[] = [];
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
  revalidatePath: () => {},
}));

const testUrl = process.env.TEST_DATABASE_URL;
// Anything that falls back to `getDb()` reaches the test database, never `.env.local`.
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  let db: ReturnType<typeof actual.createDb> | undefined;
  return {
    ...actual,
    getDb: () => {
      db ??= actual.createDb(process.env.TEST_DATABASE_URL!);
      return db.db;
    },
  };
});

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    for (const table of ["site_pages", "site_footer"]) {
      await probe.query(`select 1 from ${table} limit 1`);
    }
    return undefined;
  } catch {
    return "pages tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[PGS-020] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
// The app imports every feature, so every required upload key reference source is registered.
const { createApp } = await import("@/server/app");
const { seed } = await import("@/server/db/seed");
const { seedSample } = await import("@/server/db/seed-sample");
const { siteSettings } = await import("@/server/db/schema");
const { eq } = await import("drizzle-orm");

const BASE = "http://localhost:3000";
const MEDIA = "https://media.example";
const IMAGE_BASE = "uploads/2026/00000000-0000-4000-8000-0000000000e1";

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const legal = (over: Record<string, unknown> = {}) => ({
  title: "Privacy Policy",
  intro: "How this site handles your information.",
  body: doc("We keep little."),
  visible: true,
  metaTitle: "",
  metaDescription: "",
  indexed: true,
  ...over,
});
const footer = { wordmark: "", copyrightHolder: "", licenseLabel: "", licenseUrl: "" };

async function png(width: number, height: number): Promise<Uint8Array> {
  const bytes = await sharp({
    create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } },
  })
    .png()
    .toBuffer();
  return new Uint8Array(bytes);
}

type Page = {
  key: string;
  title: string;
  version: number;
  status: string;
  contentUpdatedAt: string | null;
};

describe.skipIf(Boolean(notReady))("pages API routes", { timeout: 60_000 }, () => {
  const db = getDb();
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const storage = createFakeStorage();
  const processed: string[] = [];

  // The public routes keep their default reads (the cached `getPublicPage` and `getFooter`, on the test database).
  const app = createApp({
    auth: () => auth,
    settings: { db: () => db },
    pages: {
      db: () => db,
      getStorage: async () => storage,
      rateLimit: async (ownerId) => {
        processed.push(ownerId);
        return { ok: true };
      },
    },
  });

  let headers: Record<string, string>;
  let ownerId: string;
  let owner: Awaited<ReturnType<typeof createTestOwner>>;
  const call = (method: string, path: string, body?: unknown, extra = headers) =>
    app.request(`${BASE}/api${path}`, {
      method,
      headers: extra,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const errorCode = async (res: Response) =>
    ((await res.json()) as { error: { code: string } }).error.code;
  const savePage = async (key: string, body: unknown) => {
    const res = await call("PUT", `/admin/pages/${key}`, body);
    expect(res.status, `PUT ${key}`).toBe(200);
    return ((await res.json()) as { page: Page }).page;
  };

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    processed.length = 0;
    storage.objects.clear();
    owner = await createTestOwner(auth);
    ownerId = owner.id;
    headers = {
      Cookie: await signInTestOwner(auth, owner),
      Origin: BASE,
      "Content-Type": "application/json",
    };
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[PGS-020] the owner lists, reads and saves pages and the footer; answers carry the bumped versions", async () => {
    await seed(db);
    await seedSample(db);
    const list = (await (await call("GET", "/admin/pages")).json()) as {
      pages: Page[];
      footer: { version: number };
      placeholders: { fullName: string; siteTitle: string; wordmark: string[] };
    };
    expect(list.pages.map((p) => [p.key, p.status, p.version])).toEqual([
      ["about", "published", 1],
      ["privacy", "published", 1],
      ["terms", "published", 1],
      ["not_found", "published", 0],
    ]);
    expect(list.footer.version).toBe(0);
    expect(list.placeholders.fullName).not.toBe("");
    expect(list.placeholders.wordmark.length).toBeGreaterThan(0);
    const one = (await (await call("GET", "/admin/pages/terms")).json()) as { page: Page };
    expect(one.page).toMatchObject({ key: "terms", title: "Terms", version: 1 });
    const saved = await savePage("terms", { ...legal({ title: "Terms of use" }), version: 1 });
    expect(saved.version).toBe(2);
    expect(revalidatedTags).toContain("pages");
    const notFound = await savePage("not_found", { title: "Lost?", intro: "", version: 0 });
    expect(notFound.version).toBe(1);
    const res = await call("PUT", "/admin/pages/footer", {
      ...footer,
      copyrightHolder: "Rivera",
      version: 0,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ footer: { copyrightHolder: "Rivera", version: 1 } });
  });

  it("[PGS-020] a session that has not passed the second factor answers 401 on every admin route", async () => {
    await savePage("privacy", { ...legal(), version: 0 });
    // Password step only: the account has TOTP, so this sign-in never becomes an owner session.
    const half = await auth.api.signInEmail({
      body: { email: owner.email, password: owner.password },
      returnHeaders: true,
    });
    expect(half.response).toMatchObject({ twoFactorRedirect: true });
    const pending = {
      Cookie: cookiesFrom(half.headers),
      Origin: BASE,
      "Content-Type": "application/json",
    };
    for (const [method, path, body] of [
      ["GET", "/admin/pages"],
      ["GET", "/admin/pages/privacy"],
      ["PUT", "/admin/pages/privacy", { ...legal({ title: "Forged" }), version: 1 }],
      ["PUT", "/admin/pages/privacy/indexed", { indexed: false, version: 1 }],
      ["PUT", "/admin/pages/footer", { ...footer, version: 0 }],
      ["POST", "/admin/pages/media/process", { kind: "photo", key: "x" }],
    ] as const) {
      const res = await call(method, path, body, pending);
      expect(res.status, `${method} ${path}`).toBe(401);
      expect(await errorCode(res)).toBe("unauthorized");
    }
    const page = (await (await call("GET", "/admin/pages/privacy")).json()) as { page: Page };
    expect(page.page).toMatchObject({ title: "Privacy Policy", version: 1 });
  });

  it("[PGS-020] a cross-origin write answers 403 and changes nothing", async () => {
    await savePage("privacy", { ...legal(), version: 0 });
    for (const [path, body] of [
      ["/admin/pages/privacy", { ...legal({ title: "Forged" }), version: 1 }],
      ["/admin/pages/privacy/indexed", { indexed: false, version: 1 }],
      ["/admin/pages/footer", { ...footer, copyrightHolder: "Forged", version: 0 }],
    ] as const) {
      const res = await call("PUT", path, body, { ...headers, Origin: "https://evil.example" });
      expect(res.status, path).toBe(403);
    }
    const page = (await (await call("GET", "/admin/pages/privacy")).json()) as { page: Page };
    expect(page.page).toMatchObject({ title: "Privacy Policy", version: 1 });
    const list = (await (await call("GET", "/admin/pages")).json()) as {
      footer: { version: number };
    };
    expect(list.footer.version).toBe(0);
  });

  it("[PGS-020] an unknown key answers 404 not_found", async () => {
    for (const [method, path, body] of [
      ["GET", "/admin/pages/contact"],
      ["PUT", "/admin/pages/contact", { ...legal(), version: 0 }],
      ["PUT", "/admin/pages/not_found/indexed", { indexed: true, version: 0 }],
    ] as const) {
      const res = await call(method, path, body);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(await errorCode(res)).toBe("not_found");
    }
  });

  it("[PGS-020] a stale version answers 409 version_conflict on every write and changes nothing", async () => {
    await savePage("privacy", { ...legal(), version: 0 });
    await call("PUT", "/admin/pages/footer", { ...footer, version: 0 });
    revalidatedTags.length = 0;
    for (const [path, body] of [
      ["/admin/pages/privacy", { ...legal({ title: "Stale" }), version: 0 }],
      ["/admin/pages/privacy/indexed", { indexed: false, version: 0 }],
      ["/admin/pages/footer", { ...footer, copyrightHolder: "Stale", version: 0 }],
    ] as const) {
      const res = await call("PUT", path, body);
      expect(res.status, path).toBe(409);
      expect(await errorCode(res)).toBe("version_conflict");
    }
    expect(revalidatedTags).toEqual([]);
    const page = (await (await call("GET", "/admin/pages/privacy")).json()) as {
      page: Page & { indexed: boolean };
    };
    expect(page.page).toMatchObject({ title: "Privacy Policy", version: 1, indexed: true });
  });

  it("[PGS-020] the In Google switch saves at once, keeps the content date and answers 404 for a page without a row", async () => {
    const created = await savePage("terms", { ...legal({ title: "Terms" }), version: 0 });
    const res = await call("PUT", "/admin/pages/terms/indexed", { indexed: false, version: 1 });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { page: Page & { indexed: boolean } };
    expect(body.page).toMatchObject({ indexed: false, version: 2 });
    expect(body.page.contentUpdatedAt).toBe(created.contentUpdatedAt);
    const missing = await call("PUT", "/admin/pages/about/indexed", { indexed: false, version: 0 });
    expect(missing.status).toBe(404);
  });

  it("[PGS-021] the public API serves a public page and answers 404 no-store once it is hidden", async () => {
    await seed(db);
    await db
      .update(siteSettings)
      .set({ storagePublicBaseUrl: MEDIA })
      .where(eq(siteSettings.id, 1));
    const src = `${IMAGE_BASE}-w1600.webp`;
    const body = {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: { src, alt: "A photo", width: 1600, height: 900, decorative: false },
        },
        { type: "paragraph", content: [{ type: "text", text: "Text" }] },
      ],
    };
    await savePage("privacy", { ...legal({ body }), version: 0 });
    const res = await call("GET", "/pages/privacy", undefined, {});
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const raw = await res.text();
    const json = JSON.parse(raw) as Record<string, unknown>;
    expect(Object.keys(json).sort()).toEqual([
      "body",
      "contentUpdatedAt",
      "intro",
      "key",
      "options",
      "seo",
      "title",
    ]);
    expect(raw).toContain(`${MEDIA}/${src}`);
    expect(raw.split(src).length).toBe(raw.split(`${MEDIA}/${src}`).length);
    expect(raw).not.toMatch(/"version"|"updatedAt"|"visible"/);
    await savePage("privacy", { ...legal({ body, visible: false }), version: 1 });
    const hidden = await call("GET", "/pages/privacy", undefined, {});
    expect(hidden.status).toBe(404);
    expect(hidden.headers.get("cache-control")).toBe("no-store");
    const never = await call("GET", "/pages/about", undefined, {});
    expect(never.status).toBe(404);
  });

  it("[PGS-021] GET /api/footer serves the footer view of the sample", async () => {
    await seed(db);
    await seedSample(db);
    const res = await call("GET", "/footer", undefined, {});
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(json).sort()).toEqual(["copyright", "legal", "links", "wordmark"]);
    expect(json.legal).toEqual([
      { id: "privacy", label: "Privacy Policy", href: "/privacy" },
      { id: "terms", label: "Terms", href: "/terms" },
    ]);
  });

  it("[PGS-007] a save through the API that removes a body image revalidates and deletes the object", async () => {
    const src = `${IMAGE_BASE}-w1600.webp`;
    await storage.put(src, new Uint8Array([1]), "image/webp");
    const body = {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: { src, alt: "A photo", width: 1600, height: 900, decorative: false },
        },
        { type: "paragraph", content: [{ type: "text", text: "Text" }] },
      ],
    };
    await savePage("about", { ...legal({ title: "About", body }), version: 0 });
    expect(storage.objects.has(src)).toBe(true);
    revalidatedTags.length = 0;
    await savePage("about", { ...legal({ title: "About", body: doc("Text") }), version: 1 });
    expect(revalidatedTags).toContain("pages");
    expect(storage.objects.has(src)).toBe(false);
  });

  it("[PGS-007] POST /media/process turns an uploaded image into the -w480, -w960 and -w1600 variants", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000101.png";
    await storage.put(key, await png(2000, 1000), "image/png");
    const res = await call("POST", "/admin/pages/media/process", { kind: "photo", key });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { key: string; variants: { key: string }[] };
    expect(body.key).toMatch(/-w1600\.webp$/);
    expect(body.variants.map((v) => v.key.match(/-w\d+\.webp$/)?.[0])).toEqual([
      "-w480.webp",
      "-w960.webp",
      "-w1600.webp",
    ]);
    expect(storage.objects.has(key)).toBe(false);
    expect(processed).toEqual([ownerId]);
  });

  it("[PGS-007] the process route answers invalid_media for an object that is not an image", async () => {
    const key = "uploads/2026/00000000-0000-4000-8000-000000000102.png";
    await storage.put(key, new TextEncoder().encode("not an image"), "image/png");
    const res = await call("POST", "/admin/pages/media/process", { kind: "photo", key });
    expect(res.status).toBe(400);
    expect(await errorCode(res)).toBe("invalid_media");
  });
});
