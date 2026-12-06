import { describe, expect, it } from "vitest";
import { budgets } from "./budgets";

describe("budgets", () => {
  it("[PLT-009] names auth, totp, contact, upload, mediaProcess and seoCheck with the specified limits, plus security (AUTH-050)", () => {
    expect(budgets).toEqual({
      auth: { limit: 5, windowSeconds: 900 },
      totp: { limit: 5, windowSeconds: 300 },
      security: { limit: 10, windowSeconds: 900 },
      contact: { limit: 5, windowSeconds: 3600 },
      upload: { limit: 30, windowSeconds: 3600 },
      mediaProcess: { limit: 30, windowSeconds: 3600 },
      seoCheck: { limit: 20, windowSeconds: 60 },
    });
  });
});
