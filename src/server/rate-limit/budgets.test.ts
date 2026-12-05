import { describe, expect, it } from "vitest";
import { budgets } from "./budgets";

describe("budgets", () => {
  it("[PLT-009] names auth, totp, contact, upload, seoCheck and svgRender with the specified limits", () => {
    expect(budgets).toEqual({
      auth: { limit: 5, windowSeconds: 900 },
      totp: { limit: 5, windowSeconds: 300 },
      contact: { limit: 5, windowSeconds: 3600 },
      upload: { limit: 30, windowSeconds: 3600 },
      seoCheck: { limit: 20, windowSeconds: 60 },
      svgRender: { limit: 20, windowSeconds: 3600 },
    });
  });
});
