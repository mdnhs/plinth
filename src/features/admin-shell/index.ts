export {
  ADMIN_PATH_HEADER,
  enforceAdminRouteAccess,
  getAdminSession,
  requireAdminPage,
  requireSignInPage,
  resolveAdminSession,
} from "./server/guard";
export { adminRedirect, safeAdminNext, type AdminSessionState } from "./lib/admin-redirect";
export { ADMIN_PAGE_ROUTES, isAdminPagePath } from "./lib/admin-routes";
export {
  adminFetch,
  type AdminFetchDeps,
  type AdminFetchInit,
  type AdminFetchResult,
} from "./lib/admin-fetch";
export { apiErrorToFieldErrors, validationSummary } from "./lib/api-errors";
export { showApiErrorToast } from "./lib/api-error-toast";
export { selectDirtyTotal, useUnsavedChanges } from "./store/unsaved-changes";
export { AdminProviders } from "./components/admin-toaster";
export { AdminPageFrame } from "./components/admin-page-frame";
export { AdminContentList } from "./components/admin-content-list";
export { AdminSkeletonList } from "./components/admin-skeleton-list";
export { OverviewDashboard, type OverviewDashboardProps } from "./components/overview-dashboard";
export {
  clearOverviewSources,
  collectOverviewData,
  registerOverviewSource,
  unregisterOverviewSource,
  type OverviewActivityItem,
  type OverviewAttentionItem,
  type OverviewChecklistItem,
  type OverviewSnapshot,
  type OverviewSource,
  type OverviewStatsContribution,
} from "./server/overview-registry";
export {
  readAdminNavCounts,
  registerAdminNavCount,
  type AdminNavCount,
} from "./server/nav-count-registry";
export {
  AdminShellMobileHeader,
  AdminShellMobileTabBar,
  AdminShellSidebar,
  AdminShellTopbar,
} from "./components/admin-shell-chrome";
export { AdminSearch } from "./components/admin-search";
export { LeaveDialog } from "./components/leave-dialog";
export { OfflineBanner, useOnline } from "./components/offline-banner";
export { MAIN_ID, SkipLink } from "./components/skip-link";
export { AdminSidebarStateProvider } from "./components/admin-sidebar-state";
export { readAdminSidebarCollapsed } from "./server/sidebar-cookie";
export {
  ADMIN_CONTENT_ROUTES,
  ADMIN_NAV_GROUPS,
  ADMIN_PRIMARY_ITEM,
  ADMIN_SITE_ROUTES,
} from "./lib/admin-nav";
