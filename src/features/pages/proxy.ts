/**
 * Narrow server entry for `src/proxy.ts` only (as `@/features/projects/proxy`): the route decision of `/about`,
 * `/privacy` and `/terms` (PGS-072) and nothing else, so the proxy bundle does not pull in the full barrel or run
 * `registerPagesHooks()`.
 */
export { pageRouteDecision, pageRouteKey, type PageRouteDecision } from "./server/route-status";
