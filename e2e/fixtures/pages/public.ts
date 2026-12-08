/*
 * Public fixture of the Pages e2e specs (footer and 404): the drawn footer of `63:1102` (a License link so "License"
 * shows; Privacy Policy and Terms come from the sample pages of `seed-sample.ts`), and the drawn 404 copy of
 * `63:1072` / `63:1073` (the defaults, OD-218). The home sections come from the samples (Experience, Projects, Tech
 * stack, Education); GitHub has no provider, the Blog posts are removed and the contact link is off by default
 * (`setContactLink`, integration 2026-12-08).
 */
export const PUBLIC_FOOTER = {
  wordmark: null,
  copyrightHolder: null,
  licenseLabel: null,
  licenseUrl: "https://example.com/license",
} as const;

export const DRAWN_NOT_FOUND = {
  title: "This page wandered off.",
  message: "The link might be broken, or the page may have moved.",
} as const;

/** The drawn wordmark and copyright of the sample profile ("Alex Rivera"). */
export const DRAWN_WORDMARK = ["Alex", "Rivera"] as const;
export const DRAWN_HOLDER = "Alex Rivera";

/** The published resume of the fixture profile (the navbar's Resume and About's "Download resume", PGS-081). */
export const PUBLIC_RESUME = {
  resumeKey: "uploads/2026/00000000-0000-4000-8000-0000000000a1.pdf",
  resumeFileName: "alex-rivera-resume.pdf",
} as const;
