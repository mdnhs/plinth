import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { errorHandler } from "./error-handler";
import { requestId } from "./request-id";
import type { AppEnv } from "./types";
import { validate } from "./validate";

const schema = z.object({ name: z.string().min(2), age: z.number(), password: z.string().min(12) });

const make = () =>
  new Hono<AppEnv>()
    .use(requestId())
    .post("/x", validate("json", schema), (c) => c.json({ ok: c.req.valid("json").name }))
    .onError(errorHandler);

const post = (app: ReturnType<typeof make>, body: unknown) =>
  app.request("/x", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("validate", () => {
  it("[PLT-003] passes valid input through", async () => {
    const res = await post(make(), { name: "Ada", age: 3, password: "long-enough-pass" });
    expect(await res.json()).toEqual({ ok: "Ada" });
  });

  it("[PLT-003] failure is 400 validation_failed with path/message issues", async () => {
    const res = await post(make(), { name: "A", age: "x", password: "long-enough-pass" });
    expect(res.status).toBe(400);
    const { error } = await res.json();
    expect(error.code).toBe("validation_failed");
    expect(error.requestId).toBeTruthy();
    expect(error.issues.map((i: { path: string[] }) => i.path)).toEqual([["name"], ["age"]]);
    expect(error.issues[0]).toEqual({ path: ["name"], message: expect.any(String) });
  });

  it("[PLT-003] never echoes secret field names or values in issues", async () => {
    const res = await post(make(), { name: "Ada", age: 3, password: "hunter2" });
    const text = await res.text();
    expect(res.status).toBe(400);
    expect(text).not.toContain("password");
    expect(text).not.toContain("hunter2");
    expect(JSON.parse(text).error.issues).toEqual([
      { path: ["[redacted]"], message: "Invalid value" },
    ]);
  });

  it("[PLT-003] malformed JSON is a 400 without library detail", async () => {
    const res = await post(make(), "{not json");
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("bad_request");
  });

  it("[PLT-003] benign field names containing secret-like substrings are not redacted", async () => {
    const app = new Hono<AppEnv>()
      .use(requestId())
      .post(
        "/x",
        validate(
          "json",
          z.object({
            code: z.string().min(5),
            keywords: z.string().min(5),
            postcode: z.string().min(5),
          }),
        ),
        (c) => c.json({}),
      )
      .onError(errorHandler);
    const res = await post(app as never, { code: "a", keywords: "a", postcode: "a" });
    const { issues } = (await res.json()).error;
    expect(issues.map((i: { path: string[] }) => i.path)).toEqual([
      ["code"],
      ["keywords"],
      ["postcode"],
    ]);
    expect(issues.every((i: { message: string }) => i.message !== "Invalid value")).toBe(true);
  });

  it("[PLT-003] exact secret field names are redacted, case-insensitively", async () => {
    const names = ["password", "Token", "totpCode", "backupCodes", "apiKey", "authorization"];
    const app = new Hono<AppEnv>()
      .use(requestId())
      .post(
        "/x",
        validate("json", z.object(Object.fromEntries(names.map((n) => [n, z.number()])))),
        (c) => c.json({}),
      )
      .onError(errorHandler);
    const res = await post(app as never, {});
    const text = await res.text();
    for (const n of names) expect(text).not.toContain(n);
    expect(JSON.parse(text).error.issues).toHaveLength(names.length);
  });
});
