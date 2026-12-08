import { HONEYPOT_FIELD } from "../schemas/messages";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listAdminRoutes } from "@/features/auth/testing";
import type { RateLimitResult } from "@/server/rate-limit/postgres";
import { createContactCrypto } from "../lib/contact-crypto";
import { contactSubmissionSchema } from "../schemas/messages";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { createApp } = await import("@/server/app");
const { CONTACT_MAX_BODY_BYTES } = await import("../api/contact-routes");
type MessagesDeps = import("../api/contact-routes").MessagesDeps;

const SITE = "https://site.example.test";
const T0 = 1_800_000_000_000;
const crypto = createContactCrypto("contact-routes-test-secret-0123456789abcdef");
const IP = "203.0.113.7";

const valid = {
  name: "Sample sender A",
  email: "sender.a@example.com",
  body: "A frontend role at your team",
  source: "section",
};

type Calls = {
  limits: { name: string; key: string; limit: number; windowSeconds: number }[];
  stored: unknown[];
  settingsReads: number;
};

/** The public routes with fakes: no database, an in-memory limiter, a frozen clock and a known secret. */
function setup(
  options: {
    formEnabled?: boolean;
    spamProtection?: boolean;
    refuse?: Record<string, RateLimitResult>;
    store?: () => Promise<unknown>;
    keys?: MessagesDeps["crypto"];
  } = {},
) {
  const calls: Calls = { limits: [], stored: [], settingsReads: 0 };
  const deps: MessagesDeps = {
    siteUrl: () => `${SITE}/`,
    now: () => new Date(T0),
    crypto: options.keys ?? crypto,
    readSettings: async () => {
      calls.settingsReads += 1;
      return {
        formEnabled: options.formEnabled ?? true,
        spamProtection: options.spamProtection ?? true,
      };
    },
    rateLimit: async (name, key, budget) => {
      calls.limits.push({ name, key, ...budget });
      return options.refuse?.[name] ?? { ok: true };
    },
    createMessage:
      (options.store as MessagesDeps["createMessage"]) ??
      (async (input) => {
        calls.stored.push(input);
        return { ok: true, stored: true };
      }),
  };
  const app = createApp({ messages: deps });
  return { app, calls };
}

const token = (age = 10_000) => crypto.signContactToken(T0 - age);

function post(
  app: ReturnType<typeof createApp>,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return app.request(`${SITE}/api/contact`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: SITE,
      "x-forwarded-for": IP,
      ...headers,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

type ErrorBody = { error: { code: string; message: string; issues?: { path: string[] }[] } };
const codeOf = async (res: Response) => ((await res.json()) as ErrorBody).error.code;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("public contact API (no database)", () => {
  it("[MSG-020] GET /api/contact/token answers a fresh signed token with no-store", async () => {
    const { app, calls } = setup();
    const res = await app.request(`${SITE}/api/contact/token`);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { token: string };
    expect(Object.keys(body)).toEqual(["token"]);
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{75}$/u);
    // Signed now: too fast at once, valid three seconds later.
    expect(crypto.verifyContactToken(body.token, T0)).toMatchObject({ reason: "too_fast" });
    expect(crypto.verifyContactToken(body.token, T0 + 3_000)).toMatchObject({ ok: true });
    // No Postgres budget and no settings read for a token.
    expect(calls.limits).toEqual([]);
    expect(calls.settingsReads).toBe(0);
  });

  it("[MSG-021] a body that is not application/json answers 415 and spends nothing", async () => {
    const { app, calls } = setup();
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data"]) {
      const res = await post(app, valid, { "Content-Type": type });
      expect(res.status, type).toBe(415);
      expect(await codeOf(res)).toBe("unsupported_media_type");
    }
    const missing = await app.request(`${SITE}/api/contact`, {
      method: "POST",
      headers: { Origin: SITE },
      body: new Blob([JSON.stringify(valid)]),
    });
    expect(missing.status).toBe(415);
    // A charset parameter is still JSON.
    const charset = await post(
      app,
      { ...valid, token: token() },
      {
        "Content-Type": "application/json; charset=utf-8",
      },
    );
    expect(charset.status).toBe(201);
    expect(calls.limits.filter((l) => l.name === "contact")).toHaveLength(1);
  });

  it("[MSG-021] a body over 8 KB answers 413 before it is parsed or any budget is spent", async () => {
    expect(CONTACT_MAX_BODY_BYTES).toBe(8 * 1024);
    const { app, calls } = setup();
    const big = await post(app, { ...valid, body: "x".repeat(8 * 1024) });
    expect(big.status).toBe(413);
    expect(await codeOf(big)).toBe("payload_too_large");
    // Not JSON at all, but too large: the size wins over the parse.
    const garbage = await post(app, "{".repeat(9 * 1024));
    expect(garbage.status).toBe(413);
    // Streamed without a Content-Length.
    const chunk = new TextEncoder().encode("x".repeat(4 * 1024));
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent >= 3) return controller.close();
        sent += 1;
        controller.enqueue(chunk);
      },
    });
    const streamed = await app.request(`${SITE}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: SITE },
      body: stream,
      // @ts-expect-error -- Node's fetch needs `duplex` for a streamed body
      duplex: "half",
    });
    expect(streamed.status).toBe(413);
    expect(calls.limits).toEqual([]);
  });

  it("[MSG-021] a missing or foreign Origin answers 403 and a preflight gets no CORS header", async () => {
    const { app, calls } = setup();
    for (const origin of ["https://evil.example", "http://site.example.test", "null", ""]) {
      const res = await post(app, valid, { Origin: origin });
      expect(res.status, origin).toBe(403);
      expect(await codeOf(res)).toBe("forbidden");
      expect(res.headers.get("access-control-allow-origin")).toBeNull();
    }
    const none = await app.request(`${SITE}/api/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(valid),
    });
    expect(none.status).toBe(403);
    const preflight = await app.request(`${SITE}/api/contact`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://evil.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type",
      },
    });
    for (const [name] of preflight.headers) expect(name).not.toMatch(/^access-control-allow-/u);
    expect(calls.limits).toEqual([]);
    expect(calls.stored).toEqual([]);
  });

  it("[MSG-092] a cross-site simple request (text/plain, other or no origin) is refused before anything runs", async () => {
    const { app, calls } = setup();
    const simple = await post(app, JSON.stringify(valid), {
      "Content-Type": "text/plain",
      Origin: "https://evil.example",
    });
    expect(simple.status).toBe(403);
    const sameSiteText = await post(app, JSON.stringify(valid), { "Content-Type": "text/plain" });
    expect(sameSiteText.status).toBe(415);
    expect(calls.limits).toEqual([]);
    expect(calls.stored).toEqual([]);
  });

  it("[MSG-022] a spent per-client budget answers 429 with Retry-After and writes nothing", async () => {
    const { app, calls } = setup({
      refuse: { contact: { ok: false, retryAfterSeconds: 1234 } },
    });
    const res = await post(app, { ...valid, token: token() });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("1234");
    expect(await codeOf(res)).toBe("rate_limited");
    expect(calls.stored).toEqual([]);
    // A refused client does not use up the site-wide budget.
    expect(calls.limits.map((l) => l.name)).toEqual(["contact"]);
  });

  it("[MSG-022] a spent site-wide budget answers 429 with Retry-After and writes nothing", async () => {
    const { app, calls } = setup({
      refuse: { contactGlobal: { ok: false, retryAfterSeconds: 60 } },
    });
    const res = await post(app, { ...valid, token: token() });
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("60");
    expect(calls.limits.map((l) => [l.name, l.limit, l.windowSeconds])).toEqual([
      ["contact", 5, 3600],
      ["contactNonce", 1, 7200],
      ["contactGlobal", 50, 3600],
    ]);
    expect(calls.limits[2]!.key).toBe("site");
    expect(calls.stored).toEqual([]);
  });

  it("[MSG-022] a site-wide refusal has its own code and copy, distinct from the per-client one", async () => {
    const site = await post(
      setup({ refuse: { contactGlobal: { ok: false, retryAfterSeconds: 60 } } }).app,
      { ...valid, token: token() },
    );
    const client = await post(
      setup({ refuse: { contact: { ok: false, retryAfterSeconds: 60 } } }).app,
      { ...valid, token: token() },
    );
    const siteBody = (await site.json()) as ErrorBody;
    const clientBody = (await client.json()) as ErrorBody;
    expect(site.status).toBe(429);
    expect(siteBody.error.code).toBe("site_busy");
    expect(clientBody.error.code).toBe("rate_limited");
    expect(siteBody.error.message).not.toBe(clientBody.error.message);
    expect(siteBody.error.message).not.toMatch(/connection/iu);
  });

  it("[MSG-022] every attempt spends the per-client budget, invalid and spam ones included", async () => {
    const { app, calls } = setup();
    await post(app, { ...valid, email: "nope" });
    await post(app, { ...valid, [HONEYPOT_FIELD]: "https://spam.example" });
    await post(app, "{not json");
    await post(app, { ...valid, token: "forged" });
    expect(calls.limits.filter((l) => l.name === "contact")).toHaveLength(4);
  });

  it("[MSG-022] a honeypot-caught request does not spend the site-wide budget", async () => {
    const { app, calls } = setup();
    expect((await post(app, { ...valid, token: token(), [HONEYPOT_FIELD]: "bot" })).status).toBe(
      201,
    );
    expect(calls.limits.map((l) => l.name)).toEqual(["contact"]);
  });

  it("[MSG-022] a request without a valid, unspent token does not spend the site-wide budget", async () => {
    const other = createContactCrypto("another-secret-another-secret-0123456789");
    for (const bad of [undefined, "forged", other.signContactToken(T0 - 10_000), token(1_000)]) {
      const { app, calls } = setup();
      expect((await post(app, { ...valid, token: bad })).status).toBe(400);
      expect(calls.limits.map((l) => l.name)).not.toContain("contactGlobal");
    }
    const replay = setup({ refuse: { contactNonce: { ok: false, retryAfterSeconds: 9 } } });
    expect((await post(replay.app, { ...valid, token: token() })).status).toBe(400);
    expect(replay.calls.limits.map((l) => l.name)).toEqual(["contact", "contactNonce"]);
  });

  it("[MSG-012] IPv6 clients are keyed by their /64 prefix, IPv4 clients by the address", async () => {
    const keyOf = async (ip: string) => {
      const { app, calls } = setup();
      await post(app, { ...valid, token: token() }, { "x-forwarded-for": ip });
      return calls.limits.find((l) => l.name === "contact")!.key;
    };
    const a = await keyOf("2001:db8:1:2::1");
    const b = await keyOf("2001:0DB8:0001:0002:ffff:eeee:dddd:cccc");
    const c = await keyOf("2001:db8:1:3::1");
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toBe(crypto.hashClientKey("2001:db8:1:2::/64"));
    expect(await keyOf("203.0.113.7")).toBe(crypto.hashClientKey("203.0.113.7"));
    expect(await keyOf("203.0.113.8")).not.toBe(await keyOf("203.0.113.7"));
    // An IPv4 address written in IPv6 form is the IPv4 client.
    expect(await keyOf("::ffff:203.0.113.7")).toBe(crypto.hashClientKey("203.0.113.7"));
  });

  it("[MSG-012] the per-client budget is keyed by the HMAC of the address, never the address itself", async () => {
    const { app, calls } = setup();
    await post(app, { ...valid, token: token() }, { "x-forwarded-for": `${IP}, 10.0.0.1` });
    const key = calls.limits.find((l) => l.name === "contact")!.key;
    expect(key).toBe(crypto.hashClientKey(IP));
    expect(key).toMatch(/^[0-9a-f]{64}$/u);
    expect(key).not.toContain(IP);
    expect(JSON.stringify(calls)).not.toContain(IP);
  });

  it("[MSG-023] a filled honeypot answers exactly what a success answers and stores nothing", async () => {
    const ok = setup();
    const success = await post(ok.app, { ...valid, token: token() });
    const spam = setup();
    const honeypot = await post(spam.app, { ...valid, token: token(), [HONEYPOT_FIELD]: "x" });
    expect(honeypot.status).toBe(success.status);
    expect(await honeypot.text()).toBe(await success.text());
    expect(spam.calls.stored).toEqual([]);
    expect(ok.calls.stored).toHaveLength(1);
  });

  it("[MSG-023] the honeypot is read from the raw JSON before the schema caps, whatever its type or length", async () => {
    for (const website of ["x".repeat(5000), 42, true, ["a"], { a: 1 }]) {
      const { app, calls } = setup();
      const res = await post(app, { ...valid, [HONEYPOT_FIELD]: website });
      expect(res.status, JSON.stringify(website).slice(0, 20)).toBe(201);
      expect(await res.json()).toEqual({ ok: true });
      expect(calls.stored).toEqual([]);
    }
    // An empty honeypot is a person: the message goes on through the checks.
    const { app, calls } = setup();
    expect((await post(app, { ...valid, token: token(), [HONEYPOT_FIELD]: "" })).status).toBe(201);
    expect(calls.stored).toHaveLength(1);
  });

  it("[MSG-091] the honeypot path reads the settings, runs the schema and verifies the token like a real submission", async () => {
    const parse = vi.spyOn(contactSubmissionSchema, "safeParse");
    const verify = vi.fn(crypto.verifyContactToken);
    const keys = { ...crypto, verifyContactToken: verify };
    const t = token();
    const real = setup({ keys });
    const success = await post(real.app, { ...valid, token: t });
    expect(real.calls.settingsReads).toBe(1);
    expect(verify).toHaveBeenCalledTimes(1);
    parse.mockClear();
    verify.mockClear();

    const spam = setup({ keys });
    const honeypot = await post(spam.app, { ...valid, token: t, [HONEYPOT_FIELD]: "filled" });
    expect(spam.calls.settingsReads).toBe(1);
    expect(parse).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify.mock.calls[0]![0]).toBe(t);
    // The nonce is not spent and nothing is stored, and the answer is the success answer.
    expect(spam.calls.limits.map((l) => l.name)).toEqual(["contact"]);
    expect(spam.calls.stored).toEqual([]);
    expect(honeypot.status).toBe(success.status);
    expect(await honeypot.text()).toBe(await success.text());
  });

  it("[MSG-024] with spam protection on, a forged, malformed or missing token answers 400 verification_failed", async () => {
    const other = createContactCrypto("another-secret-another-secret-0123456789");
    for (const bad of [other.signContactToken(T0 - 10_000), "x".repeat(75), "short", undefined]) {
      const { app, calls } = setup();
      const res = await post(app, { ...valid, token: bad });
      expect(res.status, String(bad).slice(0, 10)).toBe(400);
      const body = (await res.json()) as ErrorBody;
      expect(body.error.code).toBe("verification_failed");
      expect(body.error.issues).toBeUndefined();
      expect(calls.stored).toEqual([]);
    }
  });

  it("[MSG-024] a token younger than three seconds is refused as too fast", async () => {
    const { app, calls } = setup();
    const res = await post(app, { ...valid, token: token(2_999) });
    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("verification_failed");
    expect(calls.stored).toEqual([]);
    const { app: later } = setup();
    expect((await post(later, { ...valid, token: token(3_000) })).status).toBe(201);
  });

  it("[MSG-024] a token older than two hours is refused as expired", async () => {
    const { app, calls } = setup();
    const res = await post(app, { ...valid, token: token(2 * 60 * 60 * 1000 + 1) });
    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("verification_failed");
    expect(calls.stored).toEqual([]);
  });

  it("[MSG-024] a valid token's nonce is spent once through the contactNonce budget", async () => {
    const { app, calls } = setup({ refuse: { contactNonce: { ok: false, retryAfterSeconds: 9 } } });
    const t = token();
    const res = await post(app, { ...valid, token: t });
    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("verification_failed");
    const nonce = calls.limits.find((l) => l.name === "contactNonce")!;
    expect(nonce).toMatchObject({ limit: 1, windowSeconds: 7200 });
    expect(nonce.key).toBe((crypto.verifyContactToken(t, T0) as { nonce: string }).nonce);
    expect(calls.stored).toEqual([]);
  });

  it("[MSG-024] with spam protection off the token is not checked; the honeypot and limits still are", async () => {
    const { app, calls } = setup({ spamProtection: false });
    expect((await post(app, valid)).status).toBe(201);
    expect(calls.stored).toHaveLength(1);
    expect(calls.limits.map((l) => l.name)).toEqual(["contact", "contactGlobal"]);
    await post(app, { ...valid, [HONEYPOT_FIELD]: "bot" });
    expect(calls.stored).toHaveLength(1);
  });

  it("[MSG-025] a closed form answers 409 form_closed and stores nothing", async () => {
    const { app, calls } = setup({ formEnabled: false });
    const res = await post(app, { ...valid, token: token() });
    expect(res.status).toBe(409);
    expect(await codeOf(res)).toBe("form_closed");
    expect(calls.stored).toEqual([]);
  });

  it("[MSG-026] success is 201 with exactly { ok: true } and stores the normalised fields only", async () => {
    const { app, calls } = setup();
    const res = await post(app, {
      ...valid,
      name: "  Sample sender A ",
      token: token(),
      [HONEYPOT_FIELD]: "",
      extra: "ignored",
    });
    expect(res.status).toBe(201);
    expect(await res.text()).toBe('{"ok":true}');
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(calls.stored).toEqual([
      {
        name: "Sample sender A",
        email: "sender.a@example.com",
        body: "A frontend role at your team",
        source: "section",
      },
    ]);
  });

  it("[MSG-026] a duplicate within 10 minutes answers the same success as a new message", async () => {
    const fresh = setup({ store: async () => ({ ok: true, stored: true }) });
    const dup = setup({ store: async () => ({ ok: true, stored: false }) });
    const a = await post(fresh.app, { ...valid, token: token() });
    const b = await post(dup.app, { ...valid, token: token() });
    expect(b.status).toBe(a.status);
    expect(await b.text()).toBe(await a.text());
  });

  it("[MSG-026] each check wins over the later ones in the specified order", async () => {
    const huge = { ...valid, body: "x".repeat(9000) };
    const closed = { formEnabled: false } as const;
    const limited = { refuse: { contact: { ok: false, retryAfterSeconds: 5 } as RateLimitResult } };
    // origin > content type
    expect(
      (await post(setup().app, huge, { Origin: "", "Content-Type": "text/plain" })).status,
    ).toBe(403);
    // content type > size
    expect((await post(setup().app, huge, { "Content-Type": "text/plain" })).status).toBe(415);
    // size > rate limits
    expect((await post(setup(limited).app, huge)).status).toBe(413);
    // rate limits > JSON parse
    expect((await post(setup(limited).app, "{oops")).status).toBe(429);
    // JSON parse > honeypot
    const bad = await post(setup().app, `{"${HONEYPOT_FIELD}":"x",`);
    expect(bad.status).toBe(400);
    expect(await codeOf(bad)).toBe("invalid_json");
    // honeypot > form closed
    expect((await post(setup(closed).app, { ...valid, [HONEYPOT_FIELD]: "x" })).status).toBe(201);
    // form closed > schema
    expect((await post(setup(closed).app, { ...valid, email: "x" })).status).toBe(409);
    // schema > token
    const invalid = await post(setup().app, { ...valid, email: "x", token: "forged" });
    expect(invalid.status).toBe(400);
    const body = (await invalid.json()) as ErrorBody;
    expect(body.error.code).toBe("validation_failed");
    expect(body.error.issues?.map((i) => i.path.join("."))).toEqual(["email"]);
    // token > site-wide budget
    const busy = setup({ refuse: { contactGlobal: { ok: false, retryAfterSeconds: 5 } } });
    expect(await codeOf(await post(busy.app, { ...valid, token: "forged" }))).toBe(
      "verification_failed",
    );
    // site-wide budget > duplicate guard and insert
    expect(await codeOf(await post(busy.app, { ...valid, token: token() }))).toBe("site_busy");
    expect(busy.calls.stored).toEqual([]);
    // token > duplicate guard and insert
    const { app, calls } = setup();
    expect(await codeOf(await post(app, { ...valid, token: "forged" }))).toBe(
      "verification_failed",
    );
    expect(calls.stored).toEqual([]);
  });

  it("[MSG-026] a refusal uses the generic error shape and never echoes the submitted values", async () => {
    const secret = "visible-secret-value";
    const { app } = setup();
    const res = await post(app, {
      name: `${secret}\nsecond line`,
      email: `${secret}@`,
      body: secret,
      source: "elsewhere",
    });
    expect(res.status).toBe(400);
    const raw = await res.text();
    expect(raw).not.toContain(secret);
    const body = JSON.parse(raw) as ErrorBody;
    expect(Object.keys(body)).toEqual(["error"]);
    expect(body.error.issues?.map((i) => i.path.join(".")).sort()).toEqual([
      "email",
      "name",
      "source",
    ]);
  });

  it("[MSG-026] a JSON value that is not an object answers 400 validation_failed", async () => {
    for (const value of ["[]", '"text"', "42", "null"]) {
      const { app, calls } = setup();
      const res = await post(app, value);
      expect(res.status, value).toBe(400);
      expect(await codeOf(res)).toBe("validation_failed");
      expect(calls.stored).toEqual([]);
    }
  });

  it("[MSG-012] a failing insert answers 500 and its log line carries no submitted text or driver detail", async () => {
    const lines: string[] = [];
    for (const method of ["error", "warn", "log", "info"] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        lines.push(
          args.map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : String(a))).join(" "),
        );
      });
    }
    const secret = "visible-secret-value";
    const { app } = setup({
      store: async () => {
        const cause = Object.assign(new Error(`duplicate key (${secret})`), {
          code: "23505",
          detail: `Key (email)=(${secret}@example.com)`,
        });
        throw Object.assign(new Error(`insert failed for ${secret}`), { cause });
      },
    });
    const res = await post(app, { ...valid, name: secret, token: token() });
    expect(res.status).toBe(500);
    expect(await codeOf(res)).toBe("internal");
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).not.toContain(secret);
    expect(lines.join("\n")).not.toContain("example.com");
  });

  it("[MSG-027] the route table lists the two public contact routes and no admin route without the owner guard", () => {
    const neverCalled = () => {
      throw new Error("auth must not be resolved while listing routes");
    };
    const app = createApp({ auth: neverCalled });
    const contact = app.routes
      .filter((r) => r.path === "/api/contact" || r.path.startsWith("/api/contact/"))
      .map((r) => `${r.method} ${r.path}`);
    expect(contact).toContain("GET /api/contact/token");
    expect(contact).toContain("POST /api/contact");
    const routes = listAdminRoutes(app).filter(
      (r) =>
        r.path.startsWith("/api/admin/messages") ||
        r.path.startsWith("/api/admin/contact-settings"),
    );
    const expected = [
      "GET /api/admin/messages",
      "POST /api/admin/messages/read-all",
      "GET /api/admin/messages/:id",
      "PATCH /api/admin/messages/:id",
      "DELETE /api/admin/messages/:id",
      "POST /api/admin/messages/:id/restore",
      "GET /api/admin/contact-settings",
      "PUT /api/admin/contact-settings",
    ];
    for (const line of expected) {
      const [method, path] = line.split(" ");
      expect(routes, line).toContainEqual({ method, path, guarded: true });
    }
    expect(routes).toHaveLength(expected.length);
  });
});
