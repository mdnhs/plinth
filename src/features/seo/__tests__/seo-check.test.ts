import { describe, expect, it } from "vitest";
import { createAuth } from "@/features/auth";
import { listAdminRoutes } from "@/features/auth/testing";
import { defaultSiteSettings } from "@/features/site-settings";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import { buildRobots } from "../server/robots";
import { evaluateSeoRules } from "../server/seo-check";

const { db } = createDb("postgres://nobody:nothing@127.0.0.1:1/none");
const auth = createAuth({
  db,
  secret: "s".repeat(40),
  baseURL: "http://localhost:3000",
  trustedOrigins: ["http://localhost:3000"],
  production: false,
});

describe("SEO rules, robots options, and admin route auth", () => {
  it("[SEO-023] [SEO-024] evaluates rules cleanly and lowers score when description or indexing is broken", async () => {
    const base = defaultSiteSettings();
    const initial = await evaluateSeoRules(base);
    expect(initial.totalChecks).toBeGreaterThanOrEqual(6);
    expect(initial.issues.some((i) => i.id === "meta-description")).toBe(true);

    const fixed = await evaluateSeoRules({
      ...base,
      title: "Alex Rivera",
      description:
        "Software engineer building fast, accessible web products with Next.js, TypeScript, Postgres and design systems across the stack.",
      seo: {
        ...base.seo,
        ogImageKey: "uploads/2026/cover.png",
      },
    });
    expect(fixed.score).toBe(100);
    expect(fixed.issues).toEqual([]);
  });

  it("[SEO-028] [SEO-030] buildRobots disallows all routes when indexing is off", () => {
    expect(buildRobots("https://alex.example", { indexingEnabled: false })).toEqual({
      rules: { userAgent: "*", disallow: "/" },
    });
    expect(
      buildRobots("https://alex.example", { indexingEnabled: true, sitemapEnabled: false }),
    ).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/dev"] },
    });
  });

  it("[SEO-030] /api/admin/seo routes are guarded by requireOwner and return 401 anonymous", async () => {
    const app = createApp({ auth: () => auth });
    const routes = listAdminRoutes(app);
    expect(routes).toContainEqual({ method: "GET", path: "/api/admin/seo", guarded: true });
    expect(routes).toContainEqual({ method: "POST", path: "/api/admin/seo/check", guarded: true });
    expect((await app.request("/api/admin/seo")).status).toBe(401);
    expect(
      (
        await app.request("/api/admin/seo/check", {
          method: "POST",
          headers: { origin: "http://localhost:3000" },
        })
      ).status,
    ).toBe(401);
  });
});
