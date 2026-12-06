/**
 * Narrow server entry for `src/proxy.ts` only (Task 3 review M7): the route decision and nothing else, so the proxy
 * bundle does not pull in the full barrel (Hono routes, the sharp media pipeline) or run `registerProjectHooks()`.
 * App, server and feature code keep using `index.ts`.
 */
export { projectRouteDecision, type ProjectRouteDecision } from "./server/route-status";
