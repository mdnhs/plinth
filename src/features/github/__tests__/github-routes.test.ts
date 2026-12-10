import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { listAdminRoutes } from "@/features/auth/testing";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { githubSaveSchema } = await import("../api/github-routes");

const neverCalled = () => {
  throw new Error("auth must not be resolved while listing routes");
};

describe("GitHub route table", () => {
  it("[GHB-036] every /api/admin/github route is owner-only", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled })).filter((r) =>
      r.path.startsWith("/api/admin/github"),
    );
    const expected = [
      "GET /api/admin/github",
      "PUT /api/admin/github",
      "DELETE /api/admin/github/token",
      "POST /api/admin/github/test",
    ];
    for (const line of expected) {
      const [method, path] = line.split(" ");
      expect(routes, line).toContainEqual({ method, path, guarded: true });
    }
    expect(routes).toHaveLength(expected.length);
  });

  it("[GHB-036] exactly two public GitHub routes, and no GitHub route has a path parameter", () => {
    const app = createApp({ auth: neverCalled });
    const github = app.routes.filter((r) => /github/.test(r.path));
    const publicRoutes = new Set(
      github.filter((r) => !r.path.startsWith("/api/admin/")).map((r) => `${r.method} ${r.path}`),
    );
    expect([...publicRoutes].sort()).toEqual([
      "GET /api/cron/github-refresh",
      "POST /api/github/refresh",
    ]);
    for (const route of github) expect(route.path, route.path).not.toMatch(/[:*]/);
  });

  it("[GHB-036] no handler reads a query, a path parameter or a URL, and the save schema has no URL field", () => {
    const source = readFileSync(
      join(process.cwd(), "src/features/github/api/github-routes.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/req\.(query|queries|param|url)\b/);
    expect(source).not.toMatch(/validate\("(query|param)"/);
    expect(Object.keys(githubSaveSchema.shape).sort()).toEqual(["token", "username", "version"]);
    const withUrl = githubSaveSchema.safeParse({
      username: "alexrivera",
      version: 1,
      url: "https://evil.example/graphql",
    });
    expect(withUrl.success).toBe(false);
    const asUsername = githubSaveSchema.safeParse({
      username: "https://github.com/alexrivera",
      version: 1,
    });
    expect(asUsername.success).toBe(false);
  });
});
