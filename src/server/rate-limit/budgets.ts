export type Budget = { limit: number; windowSeconds: number };

/** Named rate-limit budgets (PLT-009); change them only here, in code. */
export const budgets = {
  auth: { limit: 5, windowSeconds: 15 * 60 },
  totp: { limit: 5, windowSeconds: 5 * 60 },
  /** Second-factor changes and password re-entry in Account & security, per owner (AUTH-050..055). */
  security: { limit: 10, windowSeconds: 15 * 60 },
  contact: { limit: 5, windowSeconds: 60 * 60 },
  /** Contact submissions site-wide, key `"site"` (MSG-022, OD-246). */
  contactGlobal: { limit: 50, windowSeconds: 60 * 60 },
  /** One use per signed contact form token: its nonce, for the token's whole two-hour life (MSG-024). */
  contactNonce: { limit: 1, windowSeconds: 2 * 60 * 60 },
  /** One presign per uploaded file, per owner (MED-004, EXP-012). */
  upload: { limit: 30, windowSeconds: 60 * 60 },
  /**
   * One media processing call per uploaded image, per owner (EXP-012, PRO-016). Separate from `upload` so a full
   * gallery (20 photos) plus logo, share image, avatar and resume fits within one hour (EXP-090).
   */
  mediaProcess: { limit: 30, windowSeconds: 60 * 60 },
  seoCheck: { limit: 20, windowSeconds: 60 },
  /** GitHub "Test connection", per owner (GHB-033). */
  githubTest: { limit: 10, windowSeconds: 10 * 60 },
  /** The public GitHub Retry, per client HMAC key as the contact budget (GHB-035). */
  githubRetry: { limit: 5, windowSeconds: 10 * 60 },
} as const satisfies Record<string, Budget>;
