import {
  ADMIN_CONTENT_ROUTES,
  AdminContentList,
  readAdminNavCounts,
  requireAdminPage,
} from "@/features/admin-shell";

export default async function AdminContentHubPage() {
  await requireAdminPage("/admin/content");
  const counts = await readAdminNavCounts();

  return (
    <div className="flex flex-col gap-space-6">
      <div className="flex flex-col gap-space-1">
        <h1 className="text-heading-admin-page text-foreground">Content</h1>
        <p className="text-body-small text-muted-foreground">
          Choose a section of your portfolio to inspect or manage.
        </p>
      </div>

      <AdminContentList routes={ADMIN_CONTENT_ROUTES} counts={counts} />
    </div>
  );
}
