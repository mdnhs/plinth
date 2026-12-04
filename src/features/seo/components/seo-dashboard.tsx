// client: SEO dashboard with live check, Google snippet preview, page table, defaults & technical switches
"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  adminFetch,
  showApiErrorToast,
  useOnline,
  useUnsavedChanges,
} from "@/features/admin-shell/client";
import type { SiteSettings } from "@/features/site-settings";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { SearchField } from "@/shared/ui/search-field";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { StatCard } from "@/shared/ui/stat-card";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Switch } from "@/shared/ui/switch";
import { Tab, Tabs } from "@/shared/ui/tab";
import { Textarea } from "@/shared/ui/textarea";
import { toast } from "@/shared/ui/toast";
import type { SeoDashboardData } from "../server/seo-check";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

function MeterBar({
  label,
  value,
  max,
  minHealthy = 0,
}: {
  label: string;
  value: number;
  max: number;
  minHealthy?: number;
}) {
  const ratio = Math.min(100, Math.round((value / max) * 100));
  const over = value > max;
  const under = value > 0 && value < minHealthy;
  const hint = value === 0 ? "empty" : over ? "too long" : under ? "too short" : "good length";
  const barTone = over || under ? "bg-warning" : value === 0 ? "bg-border" : "bg-brand";

  return (
    <div className="flex flex-col gap-space-1">
      <div className="flex items-center justify-between text-caption">
        <span className="font-medium text-foreground">{label}</span>
        <span className={over ? "text-destructive" : "text-muted-foreground"}>
          {value} / {max} · {hint}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div className={`h-full rounded-full ${barTone}`} style={{ width: `${ratio}%` }} />
      </div>
    </div>
  );
}

/**
 * `/admin/seo` screen (`SEO-020..031`, Figma `2088:16351`): stats, live SEO rules check,
 * Desktop/Mobile Google preview, indexed pages table, default template/image card, and
 * technical indexing switches (confirming before setting `noindex`).
 */
export function SeoDashboard({
  initialData,
  siteUrl,
  siteDomain,
}: {
  initialData: SeoDashboardData;
  siteUrl: string;
  siteDomain: string;
}) {
  const online = useOnline();
  const fileRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<SeoDashboardData>(initialData);
  const [checking, setChecking] = useState(false);
  const [previewMode, setPreviewMode] = useState("desktop");
  const [pageTab, setPageTab] = useState("all");
  const [pageQuery, setPageQuery] = useState("");
  const [confirmNoIndex, setConfirmNoIndex] = useState(false);

  const [savedTemplate, setSavedTemplate] = useState(
    initialData.settings.seo.titleTemplate ?? `%s | ${initialData.settings.title}`,
  );
  const [savedDescription, setSavedDescription] = useState(initialData.settings.description);
  const [savedOgKey, setSavedOgKey] = useState(initialData.settings.seo.ogImageKey);

  const [titleTemplate, setTitleTemplate] = useState(savedTemplate);
  const [description, setDescription] = useState(initialData.settings.description);
  const [ogImageKey, setOgImageKey] = useState<string | null>(initialData.settings.seo.ogImageKey);
  const [templateError, setTemplateError] = useState<string | undefined>();
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [uploading, setUploading] = useState(false);

  const defaultsDirty =
    titleTemplate.trim() !== savedTemplate.trim() ||
    description.trim() !== savedDescription.trim() ||
    ogImageKey !== savedOgKey;

  const templateInvalid = !titleTemplate.includes("%s") || titleTemplate.trim().length > 80;
  const descriptionTooLong = description.trim().length > 160;

  useEffect(() => {
    useUnsavedChanges.getState().register("seo:defaults", { dirtyCount: defaultsDirty ? 1 : 0 });
  }, [defaultsDirty]);

  useEffect(() => {
    return () => {
      useUnsavedChanges.getState().unregister("seo:defaults");
    };
  }, []);

  const handleRunCheck = async () => {
    setChecking(true);
    const res = await adminFetch<SeoDashboardData>("/api/admin/seo/check", { method: "POST" });
    setChecking(false);
    if (!res.ok) {
      showApiErrorToast(res);
      return;
    }
    setData(res.data);
    toast({ type: "success", title: "SEO check complete" });
  };

  const patchSeoSetting = async (patch: Partial<SiteSettings["seo"]>, successTitle: string) => {
    const res = await adminFetch<SiteSettings>("/api/admin/settings", {
      method: "PATCH",
      json: { version: data.settings.version, seo: patch },
    });
    if (!res.ok) {
      showApiErrorToast(res);
      return;
    }
    const fresh = await adminFetch<SeoDashboardData>("/api/admin/seo");
    if (fresh.ok) {
      setData(fresh.data);
    } else {
      setData((prev) => ({ ...prev, settings: res.data }));
    }
    toast({ type: "success", title: successTitle });
  };

  const handleSaveDefaults = async (event: FormEvent) => {
    event.preventDefault();
    if (templateInvalid) {
      setTemplateError("Title template must include %s and be at most 80 characters.");
      return;
    }
    if (descriptionTooLong || savingDefaults) return;

    setSavingDefaults(true);
    setTemplateError(undefined);
    const res = await adminFetch<SiteSettings>("/api/admin/settings", {
      method: "PATCH",
      json: {
        version: data.settings.version,
        description: description.trim(),
        seo: { titleTemplate: titleTemplate.trim(), ogImageKey },
      },
    });
    setSavingDefaults(false);

    if (!res.ok) {
      if (res.kind === "validation") {
        setTemplateError(res.fieldErrors["seo.titleTemplate"]);
      } else {
        showApiErrorToast(res);
      }
      return;
    }

    setSavedTemplate(res.data.seo.titleTemplate ?? `%s | ${res.data.title}`);
    setSavedDescription(res.data.description);
    setSavedOgKey(res.data.seo.ogImageKey);
    const fresh = await adminFetch<SeoDashboardData>("/api/admin/seo");
    setData(fresh.ok ? fresh.data : { ...data, settings: res.data });
    toast({ type: "success", title: "SEO defaults saved" });
  };

  const handleUploadImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast({ type: "error", title: "Unsupported file format" });
      return;
    }

    setUploading(true);
    const presign = await adminFetch<{
      key: string;
      url: string;
      headers: Record<string, string>;
    }>("/api/admin/storage/presign", {
      method: "POST",
      json: { contentType: file.type, size: file.size },
    });
    if (!presign.ok) {
      setUploading(false);
      showApiErrorToast(presign);
      return;
    }

    try {
      const putRes = await fetch(presign.data.url, {
        method: "PUT",
        headers: presign.data.headers,
        body: file,
      });
      if (!putRes.ok) throw new Error("Upload failed");
      setOgImageKey(presign.data.key);
      toast({
        type: "info",
        title: "Image uploaded",
        description: "Click Save defaults to keep it.",
      });
    } catch {
      toast({ type: "error", title: "Couldn't upload image" });
    } finally {
      setUploading(false);
    }
  };

  const filteredPages = useMemo(() => {
    const q = pageQuery.trim().toLowerCase();
    return data.pages.filter((page) => {
      if (pageTab === "needs-work" && (page.status === "good" || page.status === "hidden")) {
        return false;
      }
      if (pageTab === "hidden" && page.status !== "hidden") {
        return false;
      }
      if (
        q &&
        !page.label.toLowerCase().includes(q) &&
        !page.path.toLowerCase().includes(q) &&
        !page.metaTitle.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [data.pages, pageQuery, pageTab]);

  const effectiveTitle = data.settings.seo.metaTitle || data.settings.title;
  const effectiveDescription = description.trim() || data.settings.description;
  const scoreLabel = data.score >= 85 ? "Good" : data.score >= 60 ? "Fair" : "Needs work";

  return (
    <div className="flex min-w-0 flex-col gap-space-6">
      <div className="flex flex-wrap items-start justify-between gap-space-4">
        <div className="flex min-w-px flex-col gap-space-1">
          <h1 className="text-heading-admin-page text-foreground">SEO</h1>
          <p className="text-body-small text-muted-foreground">
            How your portfolio shows up in Google, and what to fix so more of the right people find
            it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-space-2-5">
          <Button asChild variant="outline">
            <a
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noopener noreferrer"
            >
              Search Console
              <Icon name="arrow-up-right-01" size={16} />
            </a>
          </Button>
          <Button
            type="button"
            variant="primary"
            leadingIcon="refresh"
            disabled={checking}
            onClick={() => void handleRunCheck()}
          >
            {checking ? "Checking…" : "Run SEO check"}
          </Button>
        </div>
      </div>

      <div className="grid gap-space-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="SEO score"
          value={`${data.score} / 100`}
          hint={`${scoreLabel} · ${data.issues.length} ${data.issues.length === 1 ? "fix" : "fixes"} left`}
          icon="checkmark-circle-02"
        />
        <StatCard label="Pages in Google" value="—" icon="globe-02" />
        <StatCard label="Search clicks · 28 days" value="—" icon="search-01" />
        <StatCard label="Avg. position" value="—" icon="view" />
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-space-4 xl:grid-cols-[minmax(0,1fr)_408px]">
        <section
          aria-labelledby="seo-issues-heading"
          className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          data-slot="seo-card"
        >
          <div
            data-slot="seo-card-header"
            className="flex flex-col gap-space-0-5 border-b border-border px-space-6 py-space-4"
          >
            <h2 id="seo-issues-heading" className="text-heading-h4 leading-[19px] text-foreground">
              Issues to fix
            </h2>
            <p className="text-caption leading-4 text-muted-foreground">
              From the last SEO check. Most take a minute or two.
            </p>
          </div>

          <div className="divide-y divide-border">
            {data.issues.length === 0 ? (
              <p className="p-space-6 text-body-small text-muted-foreground">
                Every automated SEO check passed.
              </p>
            ) : (
              data.issues.map((issue) => (
                <div
                  key={issue.id}
                  data-slot="seo-issue-row"
                  className="flex flex-wrap items-center justify-between gap-space-4 px-space-6 py-space-4"
                >
                  <div className="flex min-w-px flex-1 items-start gap-space-3">
                    <span
                      aria-hidden="true"
                      className={[
                        "flex size-9 shrink-0 items-center justify-center rounded-lg",
                        issue.severity === "error"
                          ? "bg-destructive-muted text-destructive"
                          : "bg-warning-subtle text-warning-foreground",
                      ].join(" ")}
                    >
                      <Icon name="alert-circle" size={18} />
                    </span>
                    <div className="flex min-w-px flex-col gap-space-0-5">
                      <span className="text-label-strong text-foreground">{issue.title}</span>
                      <span className="text-caption text-muted-foreground">{issue.detail}</span>
                    </div>
                  </div>
                  <Button asChild variant="outline">
                    <Link href={issue.fixHref}>{issue.fixLabel}</Link>
                  </Button>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center gap-space-2 border-t border-border bg-surface-subtle/50 px-space-6 py-space-3 text-caption text-muted-foreground">
            <Icon name="checkmark-circle-02" size={14} className="text-brand" />
            <span>
              {data.passedCount} of {data.totalChecks} checks passed
              {data.checkedAt
                ? ` · last checked ${new Date(data.checkedAt).toLocaleTimeString()}`
                : ""}
            </span>
          </div>
        </section>

        <section
          aria-labelledby="seo-google-preview-heading"
          data-slot="seo-card"
          className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        >
          <div
            data-slot="seo-card-header"
            className="flex flex-col gap-space-0-5 border-b border-border px-space-6 py-space-4"
          >
            <h2
              id="seo-google-preview-heading"
              className="text-heading-h4 leading-[19px] text-foreground"
            >
              Google preview
            </h2>
            <p className="text-caption leading-4 text-muted-foreground">
              How your homepage looks in search results.
            </p>
          </div>

          {/* Body 2088:16776: padding 20/24/24, gap 16. */}
          <div className="flex flex-col gap-space-4 px-space-6 pt-space-5 pb-space-6">
            <SegmentedControl
              label="Preview viewport"
              value={previewMode}
              onValueChange={setPreviewMode}
              options={[
                { value: "desktop", label: "Desktop" },
                { value: "mobile", label: "Mobile" },
              ]}
            />

            <div
              data-slot="google-snippet-preview"
              data-mode={previewMode}
              className={[
                "rounded-lg border border-border bg-surface-subtle p-space-4",
                previewMode === "mobile" ? "max-w-[320px]" : "w-full",
              ].join(" ")}
            >
              <p className="text-caption font-medium text-foreground">{data.settings.title}</p>
              <p className="text-mono-xsmall text-muted-foreground">{siteUrl}</p>
              <p className="mt-space-1-5 text-label-strong text-brand-foreground">
                {effectiveTitle}
              </p>
              <p className="mt-space-1 text-caption leading-4 text-muted-foreground">
                {effectiveDescription || "No homepage description set yet."}
              </p>
            </div>

            <div className="flex flex-col gap-space-3 border-t border-border pt-space-4">
              <MeterBar label="Title" value={effectiveTitle.length} max={60} />
              <MeterBar
                label="Description"
                value={effectiveDescription.length}
                max={160}
                minHealthy={120}
              />
            </div>
          </div>
        </section>
      </div>

      <section
        aria-labelledby="seo-pages-heading"
        className="min-w-0 overflow-hidden rounded-xl border border-border bg-card shadow-sm"
        data-slot="seo-card"
      >
        <div
          data-slot="seo-card-header"
          className="flex flex-col gap-space-0-5 border-b border-border px-space-6 py-space-4"
        >
          <h2 id="seo-pages-heading" className="text-heading-h4 leading-[19px] text-foreground">
            Pages
          </h2>
          <p className="text-caption leading-4 text-muted-foreground">
            Title, description and indexing for every public page.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-space-4 border-b border-border px-space-6 py-space-3">
          <Tabs label="Filter pages" value={pageTab} onValueChange={setPageTab}>
            <Tab value="all" count={data.pages.length}>
              All
            </Tab>
            <Tab
              value="needs-work"
              count={data.pages.filter((p) => p.status !== "good" && p.status !== "hidden").length}
            >
              Needs work
            </Tab>
            <Tab value="hidden" count={data.pages.filter((p) => p.status === "hidden").length}>
              Hidden
            </Tab>
          </Tabs>

          <div className="w-full sm:w-[240px]">
            <SearchField
              aria-label="Search pages"
              placeholder="Search pages…"
              value={pageQuery}
              onChange={setPageQuery}
            />
          </div>
        </div>

        <div role="tabpanel" aria-label="Filtered pages" className="w-full min-w-0">
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border text-label-group text-muted-foreground uppercase">
                  <th scope="col" className="px-space-4 py-space-3 sm:px-space-6">
                    Page
                  </th>
                  <th scope="col" className="hidden px-space-4 py-space-3 md:table-cell">
                    Meta title
                  </th>
                  <th scope="col" className="hidden px-space-4 py-space-3 md:table-cell">
                    Description
                  </th>
                  <th scope="col" className="px-space-3 py-space-3 sm:px-space-4">
                    Status
                  </th>
                  <th scope="col" className="px-space-4 py-space-3 text-right sm:px-space-6">
                    In Google
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPages.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-space-6 py-space-6 text-center text-caption text-muted-foreground"
                    >
                      No pages match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredPages.map((page) => (
                    <tr key={page.path}>
                      <td className="px-space-4 py-space-4 sm:px-space-6">
                        <p className="text-label-strong text-foreground">{page.label}</p>
                        <p className="text-mono-xsmall text-muted-foreground">
                          {siteDomain}
                          {page.path === "/" ? "" : page.path}
                        </p>
                      </td>
                      <td className="hidden px-space-4 py-space-4 text-caption text-muted-foreground md:table-cell">
                        {page.metaTitle.length} / 60
                      </td>
                      <td className="hidden px-space-4 py-space-4 text-caption text-muted-foreground md:table-cell">
                        {page.metaDescription.length === 0
                          ? "Missing"
                          : `${page.metaDescription.length} / 160`}
                      </td>
                      <td className="px-space-3 py-space-4 sm:px-space-4">
                        {page.status === "hidden" ? (
                          <StatusBadge status="hidden" />
                        ) : page.status === "good" ? (
                          <StatusBadge status="published" />
                        ) : (
                          <StatusBadge status="draft" />
                        )}
                      </td>
                      <td className="px-space-4 py-space-4 text-right sm:px-space-6">
                        <Switch
                          checked={page.indexed}
                          onCheckedChange={(checked) => {
                            if (!checked) {
                              setConfirmNoIndex(true);
                            } else {
                              void patchSeoSetting({ indexingEnabled: true }, "Indexing enabled");
                            }
                          }}
                          label={`Allow search engines on ${page.label}`}
                          labelHidden
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-space-2 border-t border-border bg-surface-subtle/50 px-space-6 py-space-3 text-caption text-muted-foreground">
          <span>
            Showing {filteredPages.length} of {data.pages.length} pages
          </span>
          <span>New pages are added here automatically when you publish.</span>
        </div>
      </section>

      <div className="grid min-w-0 grid-cols-1 items-stretch gap-space-4 xl:grid-cols-2">
        <form
          id="defaults"
          onSubmit={handleSaveDefaults}
          noValidate
          className="min-w-0 scroll-mt-[88px]"
        >
          <section
            aria-labelledby="seo-defaults-heading"
            className="overflow-hidden rounded-xl border border-border bg-card shadow-sm"
            data-slot="seo-card"
          >
            <div
              data-slot="seo-card-header"
              className="flex flex-col gap-space-0-5 border-b border-border px-space-6 py-space-4"
            >
              <h2
                id="seo-defaults-heading"
                className="text-heading-h4 leading-[19px] text-foreground"
              >
                Defaults
              </h2>
              <p className="text-caption leading-4 text-muted-foreground">
                Used on any page that doesn&apos;t set its own title, description or image.
              </p>
            </div>

            <div className="flex flex-col gap-[18px] px-space-6 pt-space-5 pb-space-6">
              <Input
                label="Title template"
                name="titleTemplate"
                helper={`%s becomes the page title, e.g. "Projects · ${data.settings.title}".`}
                value={titleTemplate}
                error={templateError}
                disabled={savingDefaults}
                onChange={(e) => {
                  setTitleTemplate(e.target.value);
                  if (templateError) setTemplateError(undefined);
                }}
              />

              <Textarea
                label="Default description"
                name="defaultDescription"
                rows={4}
                counter={`${description.length} / 160`}
                helper="Keep it between 120 and 160 characters."
                value={description}
                error={
                  descriptionTooLong ? "Keep default description under 160 characters." : undefined
                }
                disabled={savingDefaults}
                onChange={(e) => setDescription(e.target.value)}
              />

              <div className="flex flex-wrap items-center justify-between gap-space-3 rounded-lg border border-border p-space-3">
                <div className="flex flex-col">
                  <span className="text-label-small text-foreground">Social share image</span>
                  <span className="text-caption text-muted-foreground">
                    {ogImageKey ? ogImageKey : "LinkedIn, X and Slack · 1200 × 630"}
                  </span>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept={ACCEPTED_TYPES.join(",")}
                  className="sr-only"
                  aria-label="Replace social share image"
                  onChange={handleUploadImage}
                />
                <Button
                  type="button"
                  variant="outline"
                  leadingIcon="upload-04"
                  disabled={uploading || savingDefaults}
                  onClick={() => fileRef.current?.click()}
                >
                  {uploading ? "Uploading…" : "Replace"}
                </Button>
              </div>
            </div>

            <div
              data-slot="seo-card-footer"
              className="flex justify-end border-t border-border bg-surface-subtle px-space-6 py-space-3"
            >
              <Button
                type="submit"
                variant="primary"
                disabled={
                  !online ||
                  !defaultsDirty ||
                  templateInvalid ||
                  descriptionTooLong ||
                  savingDefaults
                }
              >
                {savingDefaults ? "Saving…" : "Save defaults"}
              </Button>
            </div>
          </section>
        </form>

        <section
          id="technical"
          aria-labelledby="seo-technical-heading"
          className="min-w-0 scroll-mt-[88px] overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          data-slot="seo-card"
        >
          <div
            data-slot="seo-card-header"
            className="flex flex-col gap-space-0-5 border-b border-border px-space-6 py-space-4"
          >
            <h2
              id="seo-technical-heading"
              className="text-heading-h4 leading-[19px] text-foreground"
            >
              Technical
            </h2>
            <p className="text-caption leading-4 text-muted-foreground">
              Handled for you. Change these only if you know you need to.
            </p>
          </div>

          <div className="flex flex-col gap-space-5 px-space-6 pt-space-5 pb-space-6">
            <div className="flex items-start justify-between gap-space-4">
              <div className="flex flex-col">
                <span className="text-label-strong text-foreground">Auto-generate sitemap.xml</span>
                <span className="text-caption text-muted-foreground">
                  {data.pages.length} URL · {siteDomain}/sitemap.xml
                </span>
              </div>
              <Switch
                checked={data.settings.seo.sitemapEnabled}
                onCheckedChange={(checked) =>
                  void patchSeoSetting(
                    { sitemapEnabled: checked },
                    checked ? "Sitemap enabled" : "Sitemap disabled",
                  )
                }
                label="Auto-generate sitemap.xml"
                labelHidden
              />
            </div>

            <div className="flex items-start justify-between gap-space-4">
              <div className="flex flex-col">
                <span className="text-label-strong text-foreground">
                  Let search engines index the site
                </span>
                <span className="text-caption text-muted-foreground">
                  Turn off while you&apos;re still building. Adds noindex to every page.
                </span>
              </div>
              <Switch
                checked={data.settings.seo.indexingEnabled}
                onCheckedChange={(checked) => {
                  if (!checked) {
                    setConfirmNoIndex(true);
                  } else {
                    void patchSeoSetting({ indexingEnabled: true }, "Indexing enabled");
                  }
                }}
                label="Let search engines index the site"
                labelHidden
              />
            </div>

            <div className="flex items-start justify-between gap-space-4">
              <div className="flex flex-col">
                <span className="text-label-strong text-foreground">
                  Structured data (Person schema)
                </span>
                <span className="text-caption text-muted-foreground">
                  Helps Google show your name, role and profile links.
                </span>
              </div>
              <Switch
                checked={data.settings.seo.structuredDataEnabled}
                onCheckedChange={(checked) =>
                  void patchSeoSetting(
                    { structuredDataEnabled: checked },
                    checked ? "Structured data enabled" : "Structured data disabled",
                  )
                }
                label="Structured data (Person schema)"
                labelHidden
              />
            </div>

            <div className="flex items-start justify-between gap-space-4">
              <div className="flex flex-col">
                <span className="text-label-strong text-foreground">Canonical URLs</span>
                <span className="text-caption text-muted-foreground">
                  Points copies like /?ref=linkedin to the main URL.
                </span>
              </div>
              <Switch
                checked={data.settings.seo.canonicalEnabled}
                onCheckedChange={(checked) =>
                  void patchSeoSetting(
                    { canonicalEnabled: checked },
                    checked ? "Canonical URLs enabled" : "Canonical URLs disabled",
                  )
                }
                label="Canonical URLs"
                labelHidden
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-space-3 rounded-lg border border-border px-space-4 py-space-3">
              <div className="flex items-center gap-space-3">
                <Icon name="search-01" size={18} className="text-muted-foreground" />
                <div className="flex flex-col">
                  <span className="text-label-strong text-foreground">Google Search Console</span>
                  <span className="text-caption text-muted-foreground">
                    Site metrics appear once verified outside Plinth.
                  </span>
                </div>
              </div>
              <span className="rounded-full bg-muted px-space-2-5 py-space-0-5 text-label-xsmall text-muted-foreground">
                Not connected
              </span>
            </div>
          </div>
        </section>
      </div>

      <Dialog open={confirmNoIndex} onOpenChange={setConfirmNoIndex}>
        <DialogContent>
          <DialogHeader icon="alert-circle" tone="destructive">
            <DialogTitle>Hide site from search engines?</DialogTitle>
            <DialogDescription>
              Every public page will send noindex and robots.txt will disallow crawlers until you
              turn indexing back on.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Keep indexed
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setConfirmNoIndex(false);
                void patchSeoSetting({ indexingEnabled: false }, "Search indexing disabled");
              }}
            >
              Disable indexing
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
