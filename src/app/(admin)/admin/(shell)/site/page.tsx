import Link from "next/link";
import { requireAdminPage } from "@/features/admin-shell";
import { MobileSiteSections, readHomepageLayout } from "@/features/sections";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

const MOBILE_SITE_LINKS: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/admin/settings#seo", label: "SEO & sharing", icon: "globe-02" },
  { href: "/admin/settings#contact", label: "Contact form", icon: "mail-01" },
  { href: "/admin/settings#account", label: "Account & security", icon: "lock" },
  // PGS-050 (OD-209): the Pages row, in the `109:5477` row look.
  { href: "/admin/pages", label: "Pages", icon: "file-01" },
  { href: "/admin/seo", label: "SEO", icon: "search-01" },
  { href: "/admin/settings", label: "All settings", icon: "settings-01" },
];

/**
 * Site hub page (`/admin/site`, `ADM-031..032`, `SEC-030..032`, Figma `109:5316`):
 * site status banner, inline Homepage sections list below `lg`, and Settings anchor links (the "Contact form" row
 * reaches `#contact` since the Messages slice, `ADM-032`, MSG-062).
 */
export default async function AdminSiteHubPage() {
  await requireAdminPage("/admin/site");
  const layout = await readHomepageLayout(getDb());
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
  const siteDomain = new URL(siteUrl).host;

  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-1 lg:hidden">
        <a
          href={siteUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-space-3 rounded-xl border border-border bg-background p-space-4 outline-none hover:bg-surface-subtle focus-visible:ring-focus"
        >
          <span
            aria-hidden="true"
            className="size-2.5 shrink-0 rounded-full bg-brand shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)]"
          />
          <span className="flex min-w-px flex-1 flex-col">
            <span className="text-label-strong text-foreground">Site is live</span>
            <span className="truncate text-caption text-muted-foreground">{siteDomain}</span>
          </span>
          <Icon name="arrow-up-right-01" size={18} className="text-muted-foreground" />
        </a>
      </div>

      <div className="flex flex-col gap-space-1">
        <h1 className="sr-only lg:not-sr-only lg:text-heading-admin-page lg:text-foreground">
          Site
        </h1>
        <p className="hidden text-body-small text-muted-foreground lg:block">
          Configure sections, search indexing and site-wide settings.
        </p>
      </div>

      <div className="lg:hidden">
        <MobileSiteSections initialLayout={layout} />
      </div>

      <div className="flex flex-col gap-space-3">
        <h2 className="px-space-1 text-label-group text-foreground-secondary uppercase">
          Settings
        </h2>
        <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-background">
          {MOBILE_SITE_LINKS.map((item, idx) => (
            <Link
              key={item.href}
              href={item.href}
              className={[
                "flex min-h-11 items-center gap-space-3 px-space-4 py-space-3 text-label-strong text-foreground outline-none hover:bg-surface-subtle focus-visible:ring-focus",
                idx > 0 ? "border-t border-border" : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground"
              >
                <Icon name={item.icon} size={18} />
              </span>
              <span className="min-w-px flex-1 truncate">{item.label}</span>
              <Icon name="arrow-right-02" size={16} className="text-muted-foreground" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
