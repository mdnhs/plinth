export type Budget = { limit: number; windowSeconds: number };

/** Named rate-limit budgets (PLT-009); change them only here, in code. */
export const budgets = {
  auth: { limit: 5, windowSeconds: 15 * 60 },
  totp: { limit: 5, windowSeconds: 5 * 60 },
  contact: { limit: 5, windowSeconds: 60 * 60 },
  upload: { limit: 30, windowSeconds: 60 * 60 },
  seoCheck: { limit: 20, windowSeconds: 60 },
  /** SVG logos are rasterised by librsvg, which no timeout can interrupt: a tighter budget on top of `upload`. */
  svgRender: { limit: 20, windowSeconds: 60 * 60 },
} as const satisfies Record<string, Budget>;
