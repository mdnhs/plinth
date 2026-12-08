/*
 * Admin fixture of the Pages e2e specs (PGS-030..PGS-037, PGS-050, PGS-051, PGS-101, PGS-111): the public fixture
 * (`seedPublicPages`: the sample About, Privacy and Terms, the drawn footer) plus the meta fields that give the SEO
 * Pages card rows of `2089:16633` and `2089:16736` their drawn lengths: About "41 / 60" and "138 / 160" (Good, In
 * Google on), Privacy policy "22 / 60" and "64 / 160" (Hidden from Google: the sample Privacy page is not indexed).
 * Only the lengths matter (the visual layer masks text); each string is the drawn count long.
 */
export const ADMIN_SEO_META = {
  about: {
    metaTitle: "About Alex Rivera · Software engineer, PT",
    metaDescription:
      "Software engineer in Lisbon building fast, accessible products for travel and commerce. Read about my work, studies and the tools I enjoy.",
  },
  privacy: {
    metaTitle: "Privacy · Alex Rivera.",
    metaDescription: "How this site handles your data, what it keeps and for how long.",
  },
} as const;
