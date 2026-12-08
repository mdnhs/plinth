/**
 * Narrow server entry for `src/proxy.ts` only (as `features/projects/proxy.ts`): the post route decision and nothing
 * else, so the proxy bundle does not pull in the full barrel (Hono routes, the sharp media pipeline) or run
 * `registerBlogHooks()`. App, server and feature code keep using `index.ts`.
 */
export { blogRouteDecision, type BlogRouteDecision } from "./server/route-status";
