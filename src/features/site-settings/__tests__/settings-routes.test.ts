import { describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { listAdminRoutes } from "@/features/auth/testing";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import type { SiteSettings } from "../schemas/settings";

// Never connected: a request without a session cookie is rejected before any query.
const { db } = createDb("postgres://nobody:nothing@127.0.0.1:1/none");
const auth = createAuth({
  db,
  secret: "s".repeat(40),
  baseURL: "http://localhost:3000",
  trustedOrigins: ["http://localhost:3000"],
  production: false,
});

const full: SiteSettings = {
  mode: "dark",
  accent: "violet",
  accentCustom: null,
  title: "Site",
  description: "About",
  contactEmail: "owner@example.com",
  storage: {
    accountId: "0123456789abcdef0123456789abcdef",
    bucket: "media",
    accessKeyId: "AKIAIOSFODNN7EXAMPLE",
    publicBaseUrl: "https://cdn.example.com",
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
  github: { username: "octocat" },
  version: 4,
  updatedAt: new Date(0),
};

const neverCalled = () => {
  throw new Error("must not touch the database");
};

describe("settings routes without a database", () => {
  it("[SET-005] GET /api/settings/public returns only public fields with the shared cache header", async () => {
    const getSettings = vi.fn(async () => full);
    const app = createApp({ auth: () => auth, settings: { getSettings, db: neverCalled } });
    const res = await app.request("/api/settings/public");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const body = await res.json();
    expect(body).toEqual({
      mode: "dark",
      accent: "violet",
      accentCustom: null,
      title: "Site",
      description: "About",
    });
    const text = JSON.stringify(body);
    for (const hidden of ["storage", "github", "octocat", "media", "AKIA", "version"])
      expect(text).not.toContain(hidden);
  });

  it("[SET-006] [SET-047] every admin settings route answers 401 without a session", async () => {
    const app = createApp({ auth: () => auth, settings: { db: neverCalled } });
    const calls: [string, string, unknown?][] = [
      ["GET", "/api/admin/settings"],
      ["PATCH", "/api/admin/settings", { version: 1, title: "x" }],
      ["GET", "/api/admin/settings/secrets"],
      ["PUT", "/api/admin/settings/secrets/github.token", { value: "v" }],
      ["DELETE", "/api/admin/settings/secrets/github.token"],
      ["PUT", "/api/admin/settings/secrets/unknown.key", { value: "v" }],
    ];
    for (const [method, path, body] of calls) {
      const res = await app.request(path, {
        method,
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: body ? JSON.stringify(body) : undefined,
      });
      expect(res.status, `${method} ${path}`).toBe(401);
      expect((await res.json()).error.code).toBe("unauthorized");
    }
  });

  it("[SET-006] every admin settings route is guarded by requireOwner in the route table", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    for (const [method, path] of [
      ["GET", "/api/admin/settings"],
      ["PATCH", "/api/admin/settings"],
      ["GET", "/api/admin/settings/secrets"],
      ["PUT", "/api/admin/settings/secrets/:key"],
      ["DELETE", "/api/admin/settings/secrets/:key"],
    ]) {
      expect(routes).toContainEqual({ method, path, guarded: true });
    }
    expect(routes.every((r) => r.guarded)).toBe(true);
  });
});
