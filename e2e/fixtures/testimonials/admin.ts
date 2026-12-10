// The drawn testimonials (OD-238): the three home cards `125:357`, `125:367`, `125:377` with their quotes
// (`125:360`, `125:370`, `125:380`), names, roles and companies as drawn, and the initials overrides HS, PD and PO
// (the drawn names do not derive them). The admin Sections row `91:1592` reads "3 quotes" for them. Test fixture only
// (never seeded or shipped); photos in tests are generated rasters uploaded through the browser path.
import sharp from "sharp";
import { SAMPLE_TESTIMONIALS } from "../../../src/server/db/seed-sample";
import type { testimonials } from "../../../src/server/db/schema";

export type FixtureTestimonial = Omit<
  typeof testimonials.$inferInsert,
  "id" | "position" | "version"
>;

const drawn = [
  { authorName: "Teammate name", initials: "HS" },
  { authorName: "Teammate name", initials: "PD" },
  { authorName: "Client name", initials: "PO" },
] as const;

export const ADMIN_TESTIMONIALS: FixtureTestimonial[] = SAMPLE_TESTIMONIALS.map((sample, i) => ({
  ...structuredClone(sample),
  ...drawn[i]!,
}));

/** A plain square PNG of `px` pixels (a generated photo: never a real person). */
export function generatedPhoto(px: number): Promise<Buffer> {
  return sharp({
    create: { width: px, height: px, channels: 4, background: { r: 34, g: 197, b: 94, alpha: 1 } },
  })
    .png()
    .toBuffer();
}
