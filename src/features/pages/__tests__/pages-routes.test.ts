import { describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { listAdminRoutes, ownerAuthDouble } from "@/features/auth/testing";
import type { FooterView, PublicPage } from "../schemas/pages";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { PAGES_MAX_BODY_BYTES, PUBLIC_PAGES_CACHE_CONTROL } = await import("../api/pages-routes");

const BASE = "http://localhost:3000";
const MEDIA = "https://media.example";
const IMAGE = "uploads/2026/00000000-0000-4000-8000-0000000000e1-w1600.webp";

/** An auth double: `owner` decides whether a finished-second-factor owner session exists. Never touches a database. */
function fakeAuth(owner: boolean): () => Auth {
  const auth = {
    api: {
      getSession: async () => ({
        headers: new Headers(),
        response: owner
          ? { user: { id: "owner-1", email: "owner@example.com", twoFactorEnabled: true } }
          : null,
      }),
    },
    $context: Promise.resolve({
      trustedOrigins: [],
      isTrustedOrigin: (origin: string) => origin === BASE,
    }),
  } as unknown as Auth;
  ownerAuthDouble(auth, BASE);
  return () => auth;
}

const neverCalled = () => {
  throw new Error("auth must not be resolved while listing routes");
};

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const page = {
  title: "Privacy Policy",
  intro: "",
  body: doc("Text"),
  visible: true,
  metaTitle: "",
  metaDescription: "",
  indexed: true,
};
const footer = { wordmark: "", copyrightHolder: "", licenseLabel: "", licenseUrl: "" };

/** Every admin pages route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/pages" },
  { method: "PUT", path: "/api/admin/pages/footer", body: { ...footer, version: 0 } },
  { method: "POST", path: "/api/admin/pages/media/process", body: { kind: "photo", key: "x" } },
  { method: "GET", path: "/api/admin/pages/privacy" },
  { method: "PUT", path: "/api/admin/pages/privacy", body: { ...page, version: 0 } },
  { method: "PUT", path: "/api/admin/pages/privacy/indexed", body: { indexed: false, version: 1 } },
];

function request(
  app: ReturnType<typeof createApp>,
  route: { method: string; path: string; body?: unknown },
  headers: Record<string, string> = {},
) {
  return app.request(`${BASE}${route.path}`, {
    method: route.method,
    headers: { "Content-Type": "application/json", Origin: BASE, ...headers },
    body: route.body === undefined ? undefined : JSON.stringify(route.body),
  });
}

type ErrorBody = { error: { code: string; issues?: { path: string[] }[] } };
const errorCode = async (res: Response) => ((await res.json()) as ErrorBody).error.code;
const issuePaths = async (res: Response) =>
  ((await res.json()) as ErrorBody).error.issues?.map((i) => i.path.join("."));

const publicPage = (over: Partial<PublicPage> = {}): PublicPage => ({
  key: "privacy",
  title: "Privacy Policy",
  intro: "How this site handles your information.",
  body: {
    type: "doc",
    content: [
      {
        type: "image",
        attrs: { src: IMAGE, alt: "A photo", width: 10, height: 10, decorative: false },
      },
      { type: "paragraph", content: [{ type: "text", text: "Text" }] },
    ],
  },
  bodyText: "Text",
  contentUpdatedAt: "2026-11-24T12:00:00.000Z",
  options: null,
  seo: { metaTitle: null, metaDescription: "Desc", indexed: true },
  mediaBaseUrl: MEDIA,
  ...over,
});

const footerView = (): FooterView => ({
  wordmark: ["Alex", "Rivera"],
  links: [{ id: "experience", label: "Experience", href: "/#experience" }],
  copyright: "© 2026 Alex Rivera.",
  legal: [{ id: "privacy", label: "Privacy Policy", href: "/privacy" }],
});

describe("pages API (no database)", () => {
  it("[PGS-020] every admin pages route answers 401 without an owner session", async () => {
    const app = createApp({ auth: fakeAuth(false) });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect(await errorCode(res)).toBe("unauthorized");
    }
  });

  it("[PGS-020] admin pages writes from an untrusted origin answer 403", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, route, { Origin: "https://evil.example" });
      expect(res.status, `${route.method} ${route.path}`).toBe(403);
      expect(await errorCode(res)).toBe("forbidden");
    }
  });

  it("[PGS-020] an unknown key answers 404 not_found on every key route without reading", async () => {
    const db = vi.fn(() => {
      throw new Error("an unknown key must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), pages: { db } });
    for (const route of [
      { method: "GET", path: "/api/admin/pages/contact" },
      { method: "PUT", path: "/api/admin/pages/contact", body: { ...page, version: 0 } },
      {
        method: "PUT",
        path: "/api/admin/pages/contact/indexed",
        body: { indexed: true, version: 1 },
      },
      // The 404 copy has no "In Google" switch.
      {
        method: "PUT",
        path: "/api/admin/pages/not_found/indexed",
        body: { indexed: true, version: 1 },
      },
    ]) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(404);
      expect(await errorCode(res)).toBe("not_found");
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[PGS-020] the body cap is 256 KB and a larger body answers 413 payload_too_large on every write", async () => {
    expect(PAGES_MAX_BODY_BYTES).toBe(256 * 1024);
    const app = createApp({ auth: fakeAuth(true) });
    const huge = { version: 1, padding: "x".repeat(256 * 1024) };
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, { ...route, body: huge });
      expect(res.status, `${route.method} ${route.path}`).toBe(413);
      expect(await errorCode(res)).toBe("payload_too_large");
    }
  });

  it("[PGS-020] a streamed body without Content-Length over 256 KB still answers 413", async () => {
    const app = createApp({ auth: fakeAuth(true) });
    const chunk = new TextEncoder().encode("x".repeat(64 * 1024));
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 6) return controller.close();
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const res = await app.request(`${BASE}/api/admin/pages/privacy`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(res.status).toBe(413);
  });

  it("[PGS-020] invalid bodies answer 400 validation_failed with field paths before any read", async () => {
    const db = vi.fn(() => {
      throw new Error("an invalid body must not reach the database");
    });
    const app = createApp({ auth: fakeAuth(true), pages: { db } });
    const put = (path: string, body: unknown) =>
      request(app, { method: "PUT", path: `/api/admin/pages${path}`, body });

    const legal = await put("/terms", { ...page, title: " ", body: null, version: 0 });
    expect(legal.status).toBe(400);
    expect((await issuePaths(legal))?.sort()).toEqual(["title", "visible"]);

    const options = await put("/privacy", {
      ...page,
      options: { showExperience: true, showEducation: true, showStack: true },
      version: 0,
    });
    // An unknown field is reported at its own name, so the form can point at it.
    expect(await issuePaths(options)).toEqual(["options"]);
    const extra = await put("/not_found", {
      title: "",
      intro: "",
      body: null,
      visible: true,
      version: 0,
    });
    expect((await issuePaths(extra))?.sort()).toEqual(["body", "visible"]);

    const notFound = await put("/not_found", { title: "a".repeat(81), intro: "", version: -1 });
    expect((await issuePaths(notFound))?.sort()).toEqual(["title", "version"]);

    const footerRes = await put("/footer", {
      ...footer,
      wordmark: "a\nb\nc",
      licenseUrl: "javascript:alert(1)",
      version: 0,
    });
    expect((await issuePaths(footerRes))?.sort()).toEqual(["licenseUrl", "wordmark"]);

    const indexed = await put("/about/indexed", { indexed: "no", version: 2_147_483_648 });
    expect((await issuePaths(indexed))?.sort()).toEqual(["indexed", "version"]);

    const malformed = await app.request(`${BASE}/api/admin/pages/about`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: "{not json",
    });
    expect(malformed.status).toBe(400);
    expect(db).not.toHaveBeenCalled();
  });

  it("[PGS-023] the route table lists every admin pages route as owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    const pages = routes.filter((r) => r.path.startsWith("/api/admin/pages"));
    const expected = [
      "GET /api/admin/pages",
      "PUT /api/admin/pages/footer",
      "POST /api/admin/pages/media/process",
      "GET /api/admin/pages/:key",
      "PUT /api/admin/pages/:key",
      "PUT /api/admin/pages/:key/indexed",
    ];
    for (const line of expected) {
      const [method, path] = line.split(" ");
      expect(pages, line).toContainEqual({ method, path, guarded: true });
    }
    expect(pages).toHaveLength(expected.length);
  });

  it("[PGS-021] GET /api/pages/:key returns the public page with the public cache header and image URLs", async () => {
    const app = createApp({ pages: { getPublic: async () => publicPage() } });
    const res = await app.request(`${BASE}/api/pages/privacy`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_PAGES_CACHE_CONTROL);
    expect(PUBLIC_PAGES_CACHE_CONTROL).toBe("public, s-maxage=60, stale-while-revalidate=300");
    const body = (await res.json()) as { body: { content: { attrs?: { src: string } }[] } };
    expect(body.body.content[0]!.attrs!.src).toBe(`${MEDIA}/${IMAGE}`);
  });

  it("[PGS-021] the page payload has exactly the allow-listed keys even when the read carries more", async () => {
    const leaky = publicPage({
      key: "about",
      options: { showExperience: true, showEducation: false, showStack: true },
    }) as unknown as Record<string, unknown>;
    Object.assign(leaky, {
      id: "row-1",
      version: 7,
      updatedAt: "2026-12-01T00:00:00.000Z",
      visible: true,
    });
    Object.assign(leaky.seo as object, { version: 3 });
    Object.assign(leaky.options as object, { updatedAt: "x" });
    const app = createApp({ pages: { getPublic: async () => leaky as unknown as PublicPage } });
    const raw = await (await app.request(`${BASE}/api/pages/about`)).text();
    const body = JSON.parse(raw) as Record<string, Record<string, unknown>>;
    expect(Object.keys(body).sort()).toEqual([
      "body",
      "contentUpdatedAt",
      "intro",
      "key",
      "options",
      "seo",
      "title",
    ]);
    expect(Object.keys(body.seo!).sort()).toEqual(["indexed", "metaDescription", "metaTitle"]);
    expect(Object.keys(body.options!).sort()).toEqual([
      "showEducation",
      "showExperience",
      "showStack",
    ]);
    for (const forbidden of [
      "row-1",
      "updatedAt",
      "version",
      "mediaBaseUrl",
      "bodyText",
      '"visible"',
    ]) {
      expect(raw).not.toContain(forbidden);
    }
    // The image appears only as its public URL, never as a bare upload key.
    expect(raw.split(IMAGE).length - 1).toBe(raw.split(`${MEDIA}/${IMAGE}`).length - 1);
  });

  it("[PGS-021] a page that is not public answers 404 not_found with no-store", async () => {
    const app = createApp({ pages: { getPublic: async () => null } });
    const res = await app.request(`${BASE}/api/pages/terms`);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await errorCode(res)).toBe("not_found");
  });

  it("[PGS-021] the 404 copy and unknown keys are not public pages: 404 no-store without a read", async () => {
    const getPublic = vi.fn(async () => publicPage());
    const app = createApp({ pages: { getPublic } });
    for (const key of ["not_found", "contact", "footer"]) {
      const res = await app.request(`${BASE}/api/pages/${key}`);
      expect(res.status, key).toBe(404);
      expect(res.headers.get("cache-control"), key).toBe("no-store");
    }
    expect(getPublic).not.toHaveBeenCalled();
  });

  it("[PGS-021] GET /api/footer returns the footer view, allow-listed, with the public cache header", async () => {
    const leaky = footerView() as unknown as Record<string, unknown>;
    Object.assign(leaky, { version: 4 });
    Object.assign((leaky.links as object[])[0]!, { position: 0 });
    const app = createApp({ pages: { getFooter: async () => leaky as unknown as FooterView } });
    const res = await app.request(`${BASE}/api/footer`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(PUBLIC_PAGES_CACHE_CONTROL);
    expect(await res.json()).toEqual(footerView());
  });
});
