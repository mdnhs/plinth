/**
 * Narrow server entry for `src/proxy.ts` only: the `/contact` route decision and nothing else, so the proxy bundle
 * does not pull in the full barrel (Hono routes) or run `registerMessagesHooks()`.
 */
export { contactRouteDecision, type ContactRouteDecision } from "./server/route-status";
