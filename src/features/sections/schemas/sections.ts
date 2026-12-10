import { z } from "zod";

/**
 * Fixed owner-scoped configurable section types (`SEC-001`, OD-75; `contact` is Let's Talk, MSG-040). Hero is locked first and never stored. New types are
 * appended (TST-025): a stored layout without one reads it appended at the end, visible (`normalizeSections`).
 */
export const sectionTypes = [
  "experience",
  "github",
  "projects",
  "stack",
  "education",
  "blog",
  "testimonials",
  "contact",
] as const;

export type SectionType = (typeof sectionTypes)[number];

export const sectionEntrySchema = z
  .strictObject({
    type: z.enum(sectionTypes),
    visible: z.boolean(),
    title: z.string().trim().min(1).max(80).optional(),
    intro: z.string().trim().min(1).max(200).optional(),
    /** The lead of the section's own list page when it differs from the home `intro` (OD-206); Blog only. */
    listIntro: z.string().trim().min(1).max(200).optional(),
  })
  .refine((entry) => entry.listIntro === undefined || entry.type === "blog", {
    message: "Only the blog section has a list intro",
    path: ["listIntro"],
  });

export type SectionConfig = z.infer<typeof sectionEntrySchema>;

/** Complete ordered layout permutation plus optimistic concurrency `version` (`SEC-023`, `SEC-035..039`). */
export const homepageLayoutUpdateSchema = z.strictObject({
  sections: z
    .array(sectionEntrySchema)
    .length(sectionTypes.length, "Layout must include every section type")
    .refine(
      (items) => new Set(items.map((item) => item.type)).size === sectionTypes.length,
      "Each section type must appear exactly once",
    ),
  version: z.number().int().min(0).max(2_147_483_647),
});

export type HomepageLayoutUpdate = z.infer<typeof homepageLayoutUpdateSchema>;

export type HomepageLayout = {
  sections: SectionConfig[];
  /** 0 when the `homepage_layout` row does not exist yet. */
  version: number;
  updatedAt: Date | null;
};

export type SectionSummary = {
  text: string;
  tone?: "default" | "error";
};
