import { describe, expect, it } from "vitest";
import { budgets } from "./budgets";

describe("budgets", () => {
  it("[PLT-009] names auth, totp, contact, upload, mediaProcess and seoCheck with the specified limits, plus security (AUTH-050), contactGlobal and contactNonce (MSG-022)", () => {
    expect(budgets).toEqual({
      auth: { limit: 5, windowSeconds: 900 },
      totp: { limit: 5, windowSeconds: 300 },
      security: { limit: 10, windowSeconds: 900 },
      contact: { limit: 5, windowSeconds: 3600 },
      contactGlobal: { limit: 50, windowSeconds: 3600 },
      contactNonce: { limit: 1, windowSeconds: 7200 },
      upload: { limit: 30, windowSeconds: 3600 },
      mediaProcess: { limit: 30, windowSeconds: 3600 },
      seoCheck: { limit: 20, windowSeconds: 60 },
      githubTest: { limit: 10, windowSeconds: 600 },
      githubRetry: { limit: 5, windowSeconds: 600 },
    });
  });

  it("[MSG-022] adds the site-wide contactGlobal budget (50 per hour) and the single-use contactNonce budget (1 per 2 hours)", () => {
    expect(budgets.contactGlobal).toEqual({ limit: 50, windowSeconds: 60 * 60 });
    expect(budgets.contactNonce).toEqual({ limit: 1, windowSeconds: 2 * 60 * 60 });
    // The per-client contact budget is unchanged (5 per hour).
    expect(budgets.contact).toEqual({ limit: 5, windowSeconds: 60 * 60 });
  });
});
