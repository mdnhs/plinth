import { LOGO_MAX_BYTES } from "@/shared/lib/r2-image-loader";
import {
  SCROLL_SPEED_SECONDS,
  groupInputSchema,
  scrollSpeeds,
  technologyInputSchema,
  type AdminGroup,
  type AdminTechnology,
  type TechStackScrollSpeed,
  type TechnologyInput,
} from "../schemas/tech-stack";
import { missingLogos, missingLogosLine } from "./format";

// Admin page state of the tech stack (TEC-030..TEC-044): pure helpers shared by the components and their tests.

/** The sheet's form: the technology input fields (TEC-039). */
export type TechnologyForm = TechnologyInput;

/** The fields in the sheet's order; the first invalid one takes focus (TEC-041). */
export const TECHNOLOGY_FORM_FIELDS = [
  "name",
  "groupId",
  "logoKey",
  "monogram",
  "visible",
] as const satisfies readonly (keyof TechnologyForm)[];

/** A new technology (OD-179): empty name, the chosen group, no logo, derived initials, shown on the site. */
export function emptyTechnologyForm(groupId: string): TechnologyForm {
  return { name: "", groupId, monogram: "", logoKey: null, visible: true };
}

export function formFromTechnology(tech: AdminTechnology): TechnologyForm {
  return {
    name: tech.name,
    groupId: tech.groupId,
    monogram: tech.monogram,
    logoKey: tech.logoKey,
    visible: tech.visible,
  };
}

/** How many fields differ from the loaded values (the leave dialog's "You changed N fields", TEC-043). */
export function countDirtyFields(value: TechnologyForm, baseline: TechnologyForm): number {
  return TECHNOLOGY_FORM_FIELDS.filter((field) => value[field] !== baseline[field]).length;
}

export type TechnologyValidation =
  { ok: true; input: TechnologyInput } | { ok: false; errors: Record<string, string> };

/** Client validation with the shared input schema (TEC-041): one message per field, in the sheet's order. */
export function validateTechnologyForm(value: TechnologyForm): TechnologyValidation {
  const parsed = technologyInputSchema.safeParse(value);
  if (parsed.success) return { ok: true, input: parsed.data };
  const found: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? "");
    if (key && !found[key]) found[key] = issue.message;
  }
  const errors: Record<string, string> = {};
  for (const field of TECHNOLOGY_FORM_FIELDS) if (found[field]) errors[field] = found[field];
  return { ok: false, errors };
}

/** Client validation of a group name (TEC-036): the trimmed name, or the message shown under the field. */
export function validateGroupName(
  name: string,
): { ok: true; name: string } | { ok: false; error: string } {
  const parsed = groupInputSchema.safeParse({ name });
  if (parsed.success) return { ok: true, name: parsed.data.name };
  return { ok: false, error: parsed.error.issues[0]?.message ?? "Enter a group name" };
}

/** The `name_taken` message of the group dialog (TEC-036, OD-180). */
export const NAME_TAKEN_MESSAGE = "A group with this name already exists.";

/**
 * The Missing logos banner copy (TEC-030, OD-181), or null when every visible technology has a logo (hidden ones
 * never count): "1 technology is missing a logo" / "N technologies are missing a logo" and
 * "<names> show initials on the site until you upload an SVG." ("shows" for one name).
 */
export function missingLogosBanner(
  groups: readonly AdminGroup[],
): { title: string; description: string; first: AdminTechnology } | null {
  const missing = missingLogos(groups);
  const first = missing[0];
  if (!first) return null;
  const n = missing.length;
  return {
    title: n === 1 ? "1 technology is missing a logo" : `${n} technologies are missing a logo`,
    description: `${missingLogosLine(missing.map((t) => t.name))} ${n === 1 ? "shows" : "show"} initials on the site until you upload an SVG.`,
    first,
  };
}

/**
 * The tile's accessible name (TEC-085): "Edit <name>", "Edit <name>, no logo" without a logo, and ", hidden" added for
 * a hidden technology (its visible "Hidden" caption, OD-179).
 */
export function tileLabel(tech: {
  name: string;
  logoKey: string | null;
  visible: boolean;
}): string {
  return `Edit ${tech.name}${tech.logoKey ? "" : ", no logo"}${tech.visible ? "" : ", hidden"}`;
}

/** The group delete confirm (TEC-036): "Its N technologies are removed …", "This group is empty." for none. */
export function groupDeleteDescription(count: number): string {
  if (count === 0) return "This group is empty.";
  return `Its ${count === 1 ? "1 technology is" : `${count} technologies are`} removed from the site and the admin. This can't be undone.`;
}

/** The Scroll speed options of the Display card (TEC-033, OD-175): "Slow (40s per loop)" … */
export const SCROLL_SPEED_OPTIONS = scrollSpeeds.map((value: TechStackScrollSpeed) => ({
  value,
  label: `${value[0]!.toUpperCase()}${value.slice(1)} (${SCROLL_SPEED_SECONDS[value]}s per loop)`,
}));

/** The group a new technology joins (TEC-038): `?group=` when it names a group, else the first group. */
export function preselectedGroup(
  groups: readonly { id: string }[],
  requested: string | null,
): string | null {
  if (requested && groups.some((g) => g.id === requested)) return requested;
  return groups[0]?.id ?? null;
}

/** The logo upload rule (TEC-012, OD-94): raster up to 5 MB; an SVG is rasterised to PNG first. */
export const TECH_STACK_LOGO_RULE = {
  maxBytes: LOGO_MAX_BYTES,
  svg: true,
  typeMessage: "Use an SVG, PNG, JPG or WebP logo",
} as const;

/** How long after a `router.refresh()` the page treats a URL rewrite as possibly that refresh's stale URL. */
export const STALE_REFRESH_MS = 10_000;

/**
 * What the sheet does with a new `?edit` value (TEC-038). A `router.refresh()` re-applies the URL it started with
 * when it lands, so a refresh fired by a save can rewrite the URL after the owner has already reopened (or closed)
 * the sheet: `edit` jumps back to a value the page itself wrote earlier. Such a change, not from Back or Forward
 * (popstate) and soon after a refresh, is ignored and the page's own URL put back (`restore`). Back and Forward,
 * values the page never wrote (a direct link) and changes long after a refresh are applied; the page's own write
 * needs nothing (`none`).
 */
export function sheetUrlChange(input: {
  incoming: string | null;
  lastWritten: string | null;
  written: ReadonlySet<string | null>;
  popped: boolean;
  sinceRefreshMs: number;
}): "none" | "apply" | "restore" {
  if (input.incoming === input.lastWritten) return "none";
  if (input.popped) return "apply";
  if (input.sinceRefreshMs < STALE_REFRESH_MS && input.written.has(input.incoming))
    return "restore";
  return "apply";
}
