import { cacheLife, cacheTag } from "next/cache";
import { getPublishedProfile } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { sameJson } from "@/shared/lib/rich-text/equal";
import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import { RICH_TEXT_MAX_CHARS } from "@/shared/lib/rich-text/schema";
import {
  contactSettingsPatchSchema,
  type ContactPageView,
  type ContactSettings,
  type ContactSettingsPatch,
  type LetsTalkContent,
  type PublicContactSettings,
} from "../schemas/contact-settings";
import type { ValidationFailed, VersionConflict } from "./errors";
import { parseWith } from "./inbox";
import { contactPageViewOf, letsTalkContentOf, toPublicContactSettings } from "./public-view";
import { readSettingsRow, writeSettings, type SettingsColumns } from "./queries";

export type ContactSettingsDeps = { db?: Db; now?: () => Date };

/**
 * The public contact settings (MSG-002), cached and tagged `contact`. A missing table or row reads as the defaults
 * and never throws.
 */
export async function getContactSettings(): Promise<PublicContactSettings> {
  "use cache";
  cacheTag(cacheTags.contact);
  cacheLife("max");
  return toPublicContactSettings(await readSettingsRow(getDb()));
}

/**
 * The Let's Talk content (MSG-002) from the contact settings, the site's contact email and the published profile's
 * social links; cached and tagged `contact`, `site-settings` and `profile`, so a save of any of the three refreshes it.
 */
export async function getLetsTalkContent(): Promise<LetsTalkContent> {
  "use cache";
  cacheTag(cacheTags.contact, cacheTags.siteSettings, cacheTags.profile);
  cacheLife("max");
  const [settings, site, profile] = await Promise.all([
    getContactSettings(),
    getSiteSettings(),
    getPublishedProfile(),
  ]);
  return letsTalkContentOf({
    settings,
    contactEmail: site.contactEmail,
    socialLinks: profile?.socialLinks ?? [],
  });
}

/** The Contact page (MSG-080): its fields and the Let's Talk content; cached with the same three tags. */
export async function getContactPage(): Promise<ContactPageView> {
  "use cache";
  cacheTag(cacheTags.contact, cacheTags.siteSettings, cacheTags.profile);
  cacheLife("max");
  const [settings, content] = await Promise.all([getContactSettings(), getLetsTalkContent()]);
  return contactPageViewOf(settings, content);
}

/** Uncached admin read (MSG-030): every setting and the version (0 before the first save). */
export async function readContactSettings(
  deps: ContactSettingsDeps = {},
): Promise<ContactSettings> {
  return readSettingsRow(deps.db ?? getDb());
}

/** The columns of a validated patch against the current values; refuses a Book a call label without a link. */
function mergeColumns(
  patch: ContactSettingsPatch,
  current: ContactSettings,
  now: Date,
): { ok: true; columns: SettingsColumns } | ValidationFailed {
  const { pageBody, ...rest } = patch;
  const columns: SettingsColumns = { ...rest };
  if (pageBody !== undefined) {
    const body = pageBody && !isEmptyRichText(pageBody) ? pageBody : null;
    columns.pageBody = body;
    columns.pageBodyText = body ? toPlainText(body, RICH_TEXT_MAX_CHARS) : "";
  }
  const label = columns.bookCallLabel ?? current.bookCallLabel;
  const url = columns.bookCallUrl !== undefined ? columns.bookCallUrl : current.bookCallUrl;
  if (label && !url) {
    return {
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["bookCallUrl"], message: "Add the link for this label" }],
    };
  }
  // The content date moves only when the title, the intro or the body change (MSG-008).
  const contentChanged =
    (columns.pageTitle !== undefined && columns.pageTitle !== current.pageTitle) ||
    (columns.pageIntro !== undefined && columns.pageIntro !== current.pageIntro) ||
    (columns.pageBody !== undefined && !sameJson(columns.pageBody, current.pageBody));
  if (contentChanged) columns.pageContentUpdatedAt = now;
  return { ok: true, columns };
}

/**
 * A partial contact settings save (MSG-008): validated, version-checked (`version_conflict`, nothing written and
 * nothing revalidated), then `contact` is revalidated before the answer (read-your-writes). The sitemap's contact
 * entry reads the `contact`-tagged page view, so the same tag refreshes it.
 */
export async function saveContactSettings(
  patch: unknown,
  version: number,
  deps: ContactSettingsDeps = {},
): Promise<{ ok: true; settings: ContactSettings } | ValidationFailed | VersionConflict> {
  const parsed = parseWith(contactSettingsPatchSchema, patch);
  if (!parsed.ok) return parsed;
  return saveParsedContactSettings(parsed.input, version, deps);
}

/**
 * `saveContactSettings` for a patch the caller already validated with `contactSettingsPatchSchema` (the admin
 * route): the schema's transforms run once, never on their own output.
 */
export async function saveParsedContactSettings(
  patch: ContactSettingsPatch,
  version: number,
  deps: ContactSettingsDeps = {},
): Promise<{ ok: true; settings: ContactSettings } | ValidationFailed | VersionConflict> {
  const now = (deps.now ?? (() => new Date()))();
  const result = await writeSettings(deps.db ?? getDb(), version, (current) =>
    mergeColumns(patch, current, now),
  );
  if (!result.ok) return result;
  return commitAndRevalidate([cacheTags.contact], async () => result);
}
