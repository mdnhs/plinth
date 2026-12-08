// Client-safe barrel for features/app client components (avoids importing server `next/headers`).
export {
  adminFetch,
  type AdminFetchDeps,
  type AdminFetchInit,
  type AdminFetchResult,
} from "./lib/admin-fetch";
export { apiErrorToFieldErrors, validationSummary } from "./lib/api-errors";
export { showApiErrorToast } from "./lib/api-error-toast";
export { OverviewDashboard, type OverviewDashboardProps } from "./components/overview-dashboard";
export { OfflineBanner, useOnline } from "./components/offline-banner";
export { selectDirtyTotal, useUnsavedChanges } from "./store/unsaved-changes";
export { useMobileAppBar, type MobileDetailBar } from "./store/mobile-app-bar";

export { LeaveDialog } from "./components/leave-dialog";
export { DiscardDraftDialog } from "./components/discard-draft-dialog";
export { AdminFloatingBar } from "./components/admin-floating-bar";
