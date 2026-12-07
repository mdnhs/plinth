import { describe, expect, it, vi } from "vitest";
import type { Auth } from "@/features/auth";
import { ownerAuthDouble } from "@/features/auth/testing";
import type { Db } from "@/server/db/client";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { ADMIN_MESSAGES_MAX_BODY_BYTES, ADMIN_CACHE_CONTROL } =
  await import("../api/admin-messages-routes");
const { updateMessage, readMessage, deleteMessage, restoreMessage } =
  await import("../server/inbox");

const BASE = "http://localhost:3000";
const ID = "00000000-0000-4000-8000-000000000001";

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

/** A database that must never be reached. */
const noDb = () =>
  vi.fn((): Db => {
    throw new Error("this request must not reach the database");
  });

/** Every admin messages and contact settings route with a representative body. */
const ADMIN_ROUTES: { method: string; path: string; body?: unknown }[] = [
  { method: "GET", path: "/api/admin/messages" },
  { method: "POST", path: "/api/admin/messages/read-all" },
  { method: "GET", path: `/api/admin/messages/${ID}` },
  { method: "PATCH", path: `/api/admin/messages/${ID}`, body: { read: true, version: 1 } },
  { method: "DELETE", path: `/api/admin/messages/${ID}`, body: { version: 1 } },
  { method: "POST", path: `/api/admin/messages/${ID}/restore` },
  { method: "GET", path: "/api/admin/contact-settings" },
  {
    method: "PUT",
    path: "/api/admin/contact-settings",
    body: { settings: { formEnabled: false }, version: 0 },
  },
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
const codeOf = async (res: Response) => ((await res.json()) as ErrorBody).error.code;
const issuePaths = async (res: Response) =>
  ((await res.json()) as ErrorBody).error.issues?.map((i) => i.path.join("."));

describe("admin messages API (no database)", () => {
  it("[MSG-030] every admin messages and contact settings route answers 401 without an owner session", async () => {
    const db = noDb();
    const app = createApp({ auth: fakeAuth(false), messages: { db } });
    for (const route of ADMIN_ROUTES) {
      const res = await request(app, route);
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
      expect(await codeOf(res)).toBe("unauthorized");
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[MSG-030] admin writes from an untrusted or missing origin answer 403", async () => {
    const db = noDb();
    const app = createApp({ auth: fakeAuth(true), messages: { db } });
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      for (const origin of ["https://evil.example", ""]) {
        const res = await request(app, route, { Origin: origin });
        expect(res.status, `${route.method} ${route.path} ${origin}`).toBe(403);
        expect(await codeOf(res)).toBe("forbidden");
      }
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[MSG-030] every admin answer is private, no-store, refusals included", async () => {
    expect(ADMIN_CACHE_CONTROL).toBe("private, no-store");
    const anonymous = createApp({ auth: fakeAuth(false) });
    const owner = createApp({ auth: fakeAuth(true) });
    for (const route of ADMIN_ROUTES) {
      const refused = await request(anonymous, route);
      expect(refused.headers.get("cache-control"), `${route.method} ${route.path}`).toBe(
        "private, no-store",
      );
    }
    const notFound = await request(owner, { method: "GET", path: "/api/admin/messages/nope" });
    expect(notFound.headers.get("cache-control")).toBe("private, no-store");
  });

  it("[MSG-030] the coarse API limiter's 429 on an admin messages path is private, no-store too", async () => {
    const app = createApp({ auth: fakeAuth(false) });
    let last: Response | undefined;
    for (let i = 0; i < 121; i++) {
      last = await request(app, { method: "GET", path: "/api/admin/messages" });
    }
    expect(last!.status).toBe(429);
    expect(last!.headers.get("cache-control")).toBe("private, no-store");
  });

  it("[MSG-030] an anonymous request to a non-uuid id answers 401, not 404", async () => {
    const db = noDb();
    const app = createApp({ auth: fakeAuth(false), messages: { db } });
    for (const route of ADMIN_ROUTES.filter((r) => r.path.includes(ID))) {
      const res = await request(app, {
        ...route,
        path: route.path.replace(ID, "not-a-uuid"),
        body: route.method === "GET" ? undefined : {},
      });
      expect(res.status, `${route.method} ${route.path}`).toBe(401);
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[MSG-030] an id that is not a uuid answers 404 not_found on every id route without reaching the database", async () => {
    const db = noDb();
    const app = createApp({ auth: fakeAuth(true), messages: { db } });
    for (const route of ADMIN_ROUTES.filter((r) => r.path.includes(ID))) {
      for (const bad of ["not-a-uuid", "1", `${ID}x`]) {
        const res = await request(app, {
          ...route,
          path: route.path.replace(ID, bad),
          body: route.method === "GET" ? undefined : {},
        });
        expect(res.status, `${route.method} ${bad}`).toBe(404);
        expect(await codeOf(res)).toBe("not_found");
      }
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[MSG-030] the service answers not_found for a non-uuid id before it validates the patch", async () => {
    const db = {
      select: () => {
        throw new Error("no database");
      },
    } as unknown as Db;
    expect(await updateMessage("not-a-uuid", { bogus: 1 }, -5, { db })).toEqual({
      ok: false,
      code: "not_found",
    });
    expect(await readMessage("x", { db })).toEqual({ ok: false, code: "not_found" });
    expect(await deleteMessage("x", -1, { db })).toEqual({ ok: false, code: "not_found" });
    expect(await restoreMessage("x", { db })).toEqual({ ok: false, code: "not_found" });
  });

  it("[MSG-030] the body cap is 16 KB and a larger body answers 413 payload_too_large on every write", async () => {
    expect(ADMIN_MESSAGES_MAX_BODY_BYTES).toBe(16 * 1024);
    const db = noDb();
    const app = createApp({ auth: fakeAuth(true), messages: { db } });
    const huge = { version: 1, padding: "x".repeat(16 * 1024) };
    for (const route of ADMIN_ROUTES.filter((r) => r.method !== "GET")) {
      const res = await request(app, { ...route, body: huge });
      expect(res.status, `${route.method} ${route.path}`).toBe(413);
      expect(await codeOf(res)).toBe("payload_too_large");
    }
    expect(db).not.toHaveBeenCalled();
  });

  it("[MSG-030] invalid bodies and queries answer 400 validation_failed with field paths", async () => {
    const db = noDb();
    const app = createApp({ auth: fakeAuth(true), messages: { db } });
    const call = (method: string, path: string, body?: unknown) =>
      request(app, { method, path, body });

    const patch = await call("PATCH", `/api/admin/messages/${ID}`, {
      read: "yes",
      status: "archived",
      version: 0,
    });
    expect(patch.status).toBe(400);
    expect((await issuePaths(patch))?.sort()).toEqual(["read", "status", "version"]);

    const unknownKey = await call("PATCH", `/api/admin/messages/${ID}`, {
      read: true,
      version: 1,
      body: "<b>rewrite</b>",
    });
    expect(unknownKey.status).toBe(400);

    const nothing = await call("PATCH", `/api/admin/messages/${ID}`, { version: 1 });
    expect(nothing.status).toBe(400);

    const huge = await call("DELETE", `/api/admin/messages/${ID}`, { version: 2_147_483_648 });
    expect(huge.status).toBe(400);
    expect(await issuePaths(huge)).toEqual(["version"]);

    const query = await call("GET", `/api/admin/messages?status=spam&q=${"x".repeat(101)}`);
    expect(query.status).toBe(400);
    expect((await issuePaths(query))?.sort()).toEqual(["q", "status"]);

    const settings = await call("PUT", "/api/admin/contact-settings", {
      settings: { bookCallUrl: "http://insecure.example.test", retentionDays: 7 },
      version: 0,
    });
    expect(settings.status).toBe(400);
    expect((await issuePaths(settings))?.sort()).toEqual([
      "settings.bookCallUrl",
      "settings.retentionDays",
    ]);

    const noVersion = await call("PUT", "/api/admin/contact-settings", {
      settings: { formEnabled: true },
    });
    expect(noVersion.status).toBe(400);
    expect(await issuePaths(noVersion)).toEqual(["version"]);

    const malformed = await app.request(`${BASE}/api/admin/messages/${ID}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: "{oops",
    });
    expect(malformed.status).toBe(400);
    expect(db).not.toHaveBeenCalled();
  });

  it("[MSG-031] no admin route accepts HTML or rich text in place of a message field", async () => {
    const db = noDb();
    const app = createApp({ auth: fakeAuth(true), messages: { db } });
    for (const body of [
      { topic: { type: "doc", content: [] }, version: 1 },
      { topic: "<b>Job</b>\n<script>", version: 1 },
      { body: "<script>alert(1)</script>", version: 1 },
      { name: "<b>x</b>", version: 1 },
    ]) {
      const res = await request(app, {
        method: "PATCH",
        path: `/api/admin/messages/${ID}`,
        body,
      });
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(db).not.toHaveBeenCalled();
  });
});
