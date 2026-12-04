import Link from "next/link";
import { ADMIN_CONTENT_ROUTES, requireAdminPage } from "@/features/admin-shell";
import { Icon } from "@/shared/ui/icon/icon";

export default async function AdminContentHubPage() {
  await requireAdminPage("/admin/content");

  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-1">
        <h1 className="text-heading-admin-page text-foreground">Content</h1>
        <p className="text-body-small text-muted-foreground">
          Choose a section of your portfolio to inspect or manage.
        </p>
      </div>

      <div className="flex flex-col overflow-hidden rounded-xl border border-border bg-background">
        {ADMIN_CONTENT_ROUTES.map((item, idx) => (
          <Link
            key={item.href}
            href={item.href}
            className={[
              "flex items-center gap-space-3 px-space-4 py-space-3-5 text-label-strong text-foreground outline-none hover:bg-surface-subtle focus-visible:ring-focus",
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
  );
}

