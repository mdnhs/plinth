import { describe, expect, it } from "vitest";
import { createAuth } from "@/features/auth";
import { listAdminRoutes } from "@/features/auth/testing";
import { createApp } from "@/server/app";
import { createDb } from "@/server/db/client";
import { sectionTypes } from "../schemas/sections";

const { db } = createDb("postgres://nobody:nothing@127.0.0.1:1/none");
const auth = createAuth({
  db,
  secret: "s".repeat(40),
  baseURL: "http://localhost:3000",
  trustedOrigins: ["http://localhost:3000"],
  production: false,
});

const neverCalled = () => {
  throw new Error("must not touch the database");
};

describe("sections routes without a database", () => {
  it("[SEC-038] GET and PUT /api/admin/sections reject unauthenticated requests with 401 before touching DB", async () => {
    const app = createApp({ auth: () => auth, sections: { db: neverCalled } });
    const getRes = await app.request("/api/admin/sections");
    expect(getRes.status).toBe(401);
    expect((await getRes.json()).error.code).toBe("unauthorized");

    const putRes = await app.request("/api/admin/sections", {
      method: "PUT",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({
        sections: sectionTypes.map((type) => ({ type, visible: true })),
        version: 1,
      }),
    });
    expect(putRes.status).toBe(401);
    expect((await putRes.json()).error.code).toBe("unauthorized");
  });

  it("[SEC-038] both /api/admin/sections routes are registered with requireOwner", () => {
    const routes = listAdminRoutes(createApp({ auth: neverCalled }));
    expect(routes).toContainEqual({ method: "GET", path: "/api/admin/sections", guarded: true });
    expect(routes).toContainEqual({ method: "PUT", path: "/api/admin/sections", guarded: true });
    expect(routes.every((r) => r.guarded)).toBe(true);
  });
});

