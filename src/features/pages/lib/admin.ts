import { sameJson } from "@/shared/lib/rich-text/equal";
import {
  EMPTY_RICH_TEXT,
  isEmptyRichText,
  normalizeRichText,
} from "@/shared/lib/rich-text/normalize";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import {
  PAGE_PATHS,
  codePointLength,
  footerInputSchema,
  pageInputSchema,
  type AboutPageOptions,
  type AdminFooter,
  type AdminPage,
  type PageKey,
} from "../schemas/pages";
import { copyrightLine, lastUpdatedLabel } from "./format";

/*
 * The admin form state of the Pages editors and the Footer card (PGS-032..PGS-036): what the browser edits, the
 * dirty field count of the Save Bar and the leave dialog, and the browser-side validation with the shared schemas
 * (PGS-034: the server validates the same way).
 */

/** The page names of the admin (PGS-031, PGS-033); fixed UI labels. */
const PAGE_LABELS: Record<PageKey, string> = {
  about: "About",
  privacy: "Privacy Policy",
  terms: "Terms",
  not_found: "Not found page",
};

export function pageLabel(key: PageKey): string {
  return PAGE_LABELS[key];
}

/** The list row's path line (PGS-031): the public path, or what the 404 copy is for. */
export function pagePathLabel(key: PageKey): string {
  return key === "not_found" ? "Shown for broken links" : PAGE_PATHS[key];
}

/** The editor's last-updated line (PGS-033): the content date, or "Not published yet" before the first one. */
export function lastUpdatedLine(contentUpdatedAt: string | null): string {
  return contentUpdatedAt ? lastUpdatedLabel(contentUpdatedAt) : "Not published yet";
}

/** The list row's date (PGS-031): "Updated Nov 24, 2026" (UTC, as the public last-updated line). */
export function updatedLabel(contentUpdatedAt: string): string {
  return lastUpdatedLabel(contentUpdatedAt).replace(/^Last updated · /, "Updated ");
}

/** A meter count in code points, as the SEO card counts (PGS-033, PGS-006: past `warn` warns, never blocks). */
export function metaCount(value: string, warn: number) {
  const count = codePointLength(value);
  return { count, over: count > warn, text: `${count} / ${warn}` };
}

/** One page as the editor holds it: text fields as strings (empty = the fallback), the body always a document. */
export type PageForm = {
  title: string;
  intro: string;
  body: RichTextDoc;
  visible: boolean;
  options: AboutPageOptions | null;
  metaTitle: string;
  metaDescription: string;
  indexed: boolean;
};

export function pageFormOf(page: AdminPage): PageForm {
  return {
    title: page.title,
    intro: page.intro,
    body: page.body ? normalizeRichText(page.body) : EMPTY_RICH_TEXT,
    visible: page.visible,
    options: page.options,
    metaTitle: page.metaTitle ?? "",
    metaDescription: page.metaDescription ?? "",
    indexed: page.indexed,
  };
}

const bodyOf = (doc: RichTextDoc) => (isEmptyRichText(doc) ? null : normalizeRichText(doc));

/**
 * Edited fields for "Unsaved changes · N fields edited" and the leave dialog (PGS-035): each text field, the body,
 * each switch and each About section switch counts once; an empty body equals any other empty body.
 */
export function countDirtyPageFields(current: PageForm, baseline: PageForm): number {
  let count = 0;
  for (const key of ["title", "intro", "metaTitle", "metaDescription"] as const) {
    if (current[key] !== baseline[key]) count += 1;
  }
  if (current.visible !== baseline.visible) count += 1;
  if (current.indexed !== baseline.indexed) count += 1;
  if (!sameJson(bodyOf(current.body), bodyOf(baseline.body))) count += 1;
  for (const key of ["showExperience", "showEducation", "showStack"] as const) {
    if ((current.options?.[key] ?? true) !== (baseline.options?.[key] ?? true)) count += 1;
  }
  return count;
}

/** The fields of a key (PGS-006): `options` only on About; the 404 copy is `{ title, intro }`. */
function pageFields(key: PageKey, form: PageForm) {
  if (key === "not_found") return { title: form.title, intro: form.intro };
  return {
    title: form.title,
    intro: form.intro,
    body: bodyOf(form.body),
    visible: form.visible,
    ...(key === "about" && form.options ? { options: form.options } : {}),
    metaTitle: form.metaTitle,
    metaDescription: form.metaDescription,
    indexed: form.indexed,
  };
}

/** `PUT /api/admin/pages/:key` (PGS-004, PGS-034): the key's fields plus the version they were read at. */
export function pageSaveBody(key: PageKey, form: PageForm, version: number) {
  return { ...pageFields(key, form), version };
}

type Issue = { path: PropertyKey[]; message: string };

/** The first message per field path ("visible", "title", "body"). */
export function issuesToErrors(issues: readonly Issue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const path = issue.path.map(String)[0] ?? "";
    if (path && !out[path]) out[path] = issue.message;
  }
  return out;
}

/** Browser validation with the shared schema (PGS-034); `{}` when the page can be saved. */
export function validatePageForm(key: PageKey, form: PageForm): Record<string, string> {
  const parsed = pageInputSchema(key).safeParse(pageFields(key, form));
  return parsed.success ? {} : issuesToErrors(parsed.error.issues);
}

/** The Footer card's fields as strings (PGS-032). */
export type FooterForm = {
  wordmark: string;
  copyrightHolder: string;
  licenseLabel: string;
  licenseUrl: string;
};

export function footerFormOf(footer: AdminFooter): FooterForm {
  return {
    wordmark: footer.wordmark ?? "",
    copyrightHolder: footer.copyrightHolder ?? "",
    licenseLabel: footer.licenseLabel ?? "",
    licenseUrl: footer.licenseUrl ?? "",
  };
}

export function countDirtyFooterFields(current: FooterForm, baseline: FooterForm): number {
  return (Object.keys(current) as (keyof FooterForm)[]).filter(
    (key) => current[key] !== baseline[key],
  ).length;
}

export function validateFooterForm(form: FooterForm): Record<string, string> {
  const parsed = footerInputSchema.safeParse(form);
  return parsed.success ? {} : issuesToErrors(parsed.error.issues);
}

/** `PUT /api/admin/pages/footer` (PGS-005): empty fields are sent as null (the derived defaults). */
export function footerSaveBody(form: FooterForm, version: number) {
  const orNull = (value: string) => (value.trim() === "" ? null : value);
  return {
    wordmark: orNull(form.wordmark),
    copyrightHolder: orNull(form.copyrightHolder),
    licenseLabel: orNull(form.licenseLabel),
    licenseUrl: orNull(form.licenseUrl),
    version,
  };
}

/**
 * The Footer card's live preview (PGS-032): the copyright line (the holder, else the full name, else the site title)
 * and the legal links the footer would show (License with a URL, then each public legal page), as PGS-065.
 */
export function footerPreview(
  form: FooterForm,
  placeholders: { fullName: string; siteTitle: string },
  pages: readonly AdminPage[],
  year: number,
): { copyright: string; legal: string[] } {
  const holder =
    form.copyrightHolder.trim() || placeholders.fullName.trim() || placeholders.siteTitle.trim();
  const legal: string[] = [];
  if (form.licenseUrl.trim()) legal.push(form.licenseLabel.trim() || "License");
  for (const key of ["privacy", "terms"] as const) {
    if (pages.find((p) => p.key === key)?.public) legal.push(PAGE_LABELS[key]);
  }
  return { copyright: copyrightLine(holder, year), legal };
}
