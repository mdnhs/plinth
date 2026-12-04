import {
  readSeoCheckRecord,
  readSiteSettings,
  writeSeoCheckRecord,
  type SiteSettings,
} from "@/features/site-settings";
import type { Db } from "@/server/db/client";
import type { SeoCheckIssueRow } from "@/server/db/schema";

export type SeoRuleOutcome = {
  id: string;
  passed: boolean;
  severity: "error" | "warning";
  title: string;
  detail: string;
  fixHref: string;
  fixLabel: string;
};

export type SeoRuleEvaluator = (settings: SiteSettings) => Promise<SeoRuleOutcome> | SeoRuleOutcome;

const registeredRules = new Map<string, SeoRuleEvaluator>();

/** Registers a slice-provided SEO audit rule (`SEO-023`). */
export function registerSeoRule(id: string, evaluator: SeoRuleEvaluator): void {
  registeredRules.set(id, evaluator);
}

const builtInRules: Array<{ id: string; evaluate: SeoRuleEvaluator }> = [
  {
    id: "site-title",
    evaluate: (s) => ({
      id: "site-title",
      passed: s.title.trim().length > 0,
      severity: "error",
      title: "Site title is missing",
      detail: "Search engines and social share cards need your portfolio title.",
      fixHref: "/admin/settings#general",
      fixLabel: "Set title",
    }),
  },
  {
    id: "meta-title-length",
    evaluate: (s) => {
      const effective = s.seo.metaTitle || s.title;
      return {
        id: "meta-title-length",
        passed: effective.length > 0 && effective.length <= 60,
        severity: "warning",
        title: `Homepage meta title is ${effective.length} characters (keep ≤ 60)`,
        detail: "Long titles are truncated in Google search results.",
        fixHref: "/admin/settings#seo",
        fixLabel: "Shorten title",
      };
    },
  },
  {
    id: "meta-description",
    evaluate: (s) => {
      const len = s.description.trim().length;
      if (len === 0) {
        return {
          id: "meta-description",
          passed: false,
          severity: "error",
          title: "Homepage meta description is empty",
          detail: "Add 120 to 160 characters so Google shows a tailored summary.",
          fixHref: "/admin/seo#defaults",
          fixLabel: "Write description",
        };
      }
      if (len < 120) {
        return {
          id: "meta-description",
          passed: false,
          severity: "warning",
          title: `Homepage description is ${len} characters (aim for 120–160)`,
          detail: "Longer snippets give visitors more context in search results.",
          fixHref: "/admin/seo#defaults",
          fixLabel: "Expand description",
        };
      }
      if (len > 160) {
        return {
          id: "meta-description",
          passed: false,
          severity: "error",
          title: `Homepage description is ${len} characters (limit 160)`,
          detail: "Descriptions over 160 characters get cut off in results.",
          fixHref: "/admin/seo#defaults",
          fixLabel: "Trim description",
        };
      }
      return {
        id: "meta-description",
        passed: true,
        severity: "warning",
        title: "Homepage meta description length is healthy",
        detail: `${len} characters.`,
        fixHref: "/admin/seo#defaults",
        fixLabel: "Edit",
      };
    },
  },
  {
    id: "og-image",
    evaluate: (s) => ({
      id: "og-image",
      passed: Boolean(s.seo.ogImageKey),
      severity: "warning",
      title: "Custom social share image is not uploaded",
      detail: "Using generated fallback OG image; upload a 1200 × 630 cover in SEO & sharing.",
      fixHref: "/admin/settings#seo",
      fixLabel: "Upload image",
    }),
  },
  {
    id: "sitemap-enabled",
    evaluate: (s) => ({
      id: "sitemap-enabled",
      passed: s.seo.sitemapEnabled,
      severity: "warning",
      title: "XML sitemap is disabled",
      detail: "Enable sitemap.xml so crawlers discover all published pages quickly.",
      fixHref: "/admin/seo#technical",
      fixLabel: "Enable sitemap",
    }),
  },
  {
    id: "indexing-enabled",
    evaluate: (s) => ({
      id: "indexing-enabled",
      passed: s.seo.indexingEnabled,
      severity: "error",
      title: "Search engines are blocked from indexing",
      detail: "Public pages carry noindex and robots.txt disallows crawlers.",
      fixHref: "/admin/seo#technical",
      fixLabel: "Allow indexing",
    }),
  },
];

export async function evaluateSeoRules(settings: SiteSettings) {
  const outcomes = await Promise.all([
    ...builtInRules.map((r) => Promise.resolve(r.evaluate(settings))),
    ...[...registeredRules.values()].map((fn) => Promise.resolve(fn(settings))),
  ]);
  const totalChecks = outcomes.length;
  const passedCount = outcomes.filter((o) => o.passed).length;
  const score = totalChecks === 0 ? 100 : Math.round((passedCount / totalChecks) * 100);
  const issues: SeoCheckIssueRow[] = outcomes
    .filter((o) => !o.passed)
    .map(({ id, severity, title, detail, fixHref, fixLabel }) => ({
      id,
      severity,
      title,
      detail,
      fixHref,
      fixLabel,
    }));

  return { score, passedCount, totalChecks, issues };
}

export type SeoPageRow = {
  path: string;
  label: string;
  metaTitle: string;
  metaDescription: string;
  status: "good" | "no_description" | "title_too_long" | "hidden";
  indexed: boolean;
};

export function buildSeoPages(settings: SiteSettings): SeoPageRow[] {
  const effectiveTitle = settings.seo.metaTitle || settings.title;
  const desc = settings.description.trim();
  const status: SeoPageRow["status"] = !settings.seo.indexingEnabled
    ? "hidden"
    : desc.length === 0
      ? "no_description"
      : effectiveTitle.length > 60
        ? "title_too_long"
        : "good";
  return [
    {
      path: "/",
      label: "Home",
      metaTitle: effectiveTitle,
      metaDescription: desc,
      status,
      indexed: settings.seo.indexingEnabled,
    },
  ];
}

export type SeoDashboardData = {
  settings: SiteSettings;
  score: number;
  passedCount: number;
  totalChecks: number;
  issues: SeoCheckIssueRow[];
  checkedAt: string | null;
  pages: SeoPageRow[];
};

export async function getSeoDashboardData(db: Db): Promise<SeoDashboardData> {
  const [settings, stored] = await Promise.all([readSiteSettings(db), readSeoCheckRecord(db)]);
  const live = stored.result ?? (await evaluateSeoRules(settings));
  return {
    settings,
    score: live.score,
    passedCount: live.passedCount,
    totalChecks: live.totalChecks,
    issues: live.issues,
    checkedAt: stored.checkedAt ? stored.checkedAt.toISOString() : null,
    pages: buildSeoPages(settings),
  };
}

export async function runSeoCheck(db: Db): Promise<SeoDashboardData> {
  const settings = await readSiteSettings(db);
  const result = await evaluateSeoRules(settings);
  const checkedAt = new Date();
  await writeSeoCheckRecord(db, checkedAt, result);
  return {
    settings,
    ...result,
    checkedAt: checkedAt.toISOString(),
    pages: buildSeoPages(settings),
  };
}

