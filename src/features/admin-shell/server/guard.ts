import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth, type Auth, type Owner } from "@/features/auth";
import { adminRedirect, type AdminSessionState } from "../lib/admin-redirect";

/** Header set by `src/proxy.ts` with the original `/admin...` pathname + search for Server Components. */
export const ADMIN_PATH_HEADER = "x-plinth-admin-path";

function hasCookie(cookieHeader: string | null, cookieName: string): boolean {
  if (!cookieHeader) return false;
  for (const part of cookieHeader.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (name === cookieName && value.length > 0) return true;
  }
  return false;
}

/**
 * Resolves the admin session state from raw request headers (ADM-004..006). A session counts only when TOTP
 * enrolment is finished (`twoFactorEnabled === true`), matching `requireOwner`.
 */
export async function resolveAdminSession(
  requestHeaders: Headers,
  auth: Auth = getAuth(),
): Promise<AdminSessionState> {
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (session?.user && session.user.twoFactorEnabled === true) {
    return { state: "owner", owner: { id: session.user.id, email: session.user.email } };
  }
  const ctx = await auth.$context;
  const twoFactorCookie = ctx.createAuthCookie("two_factor").name;
  if (hasCookie(requestHeaders.get("cookie"), twoFactorCookie)) {
    return { state: "two_factor_pending" };
  }
  return { state: "signed_out" };
}

/** Reads the current request headers and resolves the admin session state. */
export async function getAdminSession(): Promise<AdminSessionState> {
  return resolveAdminSession(await adminRequestHeaders());
}

/**
 * The request headers for an admin guard, after `connection()`: the guard's session read is uncached and per
 * request, so the admin render is explicitly request-time (ADM-009). Without it a runtime prefetch prerendered the
 * layout with real cookies, ran the Better Auth and Drizzle reads (Drizzle calls `Date.now()`, which next dev
 * reports while prerendering) and then hit `"use cache"` reads after the prerender had ended.
 */
async function adminRequestHeaders(): Promise<Headers> {
  await connection();
  return headers();
}

function splitTarget(target: string): { pathname: string; search: string } {
  const q = target.indexOf("?");
  if (q === -1) return { pathname: target, search: "" };
  return { pathname: target.slice(0, q), search: target.slice(q) };
}

/**
 * Root-layout gate for `/admin/*` (ADM-004..006): runs before the `(admin)` root layout emits `<html>` so
 * redirects return a real HTTP 307 instead of streaming after a 200 status. Protected layouts and page loaders
 * still call `requireAdminPage` as defense in depth (ADM-008).
 */
export async function enforceAdminRouteAccess(): Promise<void> {
  const requestHeaders = await adminRequestHeaders();
  const target = requestHeaders.get(ADMIN_PATH_HEADER);
  if (!target) return;
  const session = await resolveAdminSession(requestHeaders);
  const { pathname, search } = splitTarget(target);
  const destination = adminRedirect(pathname, search, session);
  if (destination) redirect(destination);
}

/**
 * Server guard for every protected admin layout and page (ADM-004, ADM-005, ADM-008). Redirects before any
 * owner data can be read; returns the authenticated owner when allowed.
 */
export async function requireAdminPage(next?: string): Promise<Owner> {
  const requestHeaders = await adminRequestHeaders();
  const session = await resolveAdminSession(requestHeaders);
  const target = next ?? requestHeaders.get(ADMIN_PATH_HEADER) ?? "/admin";
  const { pathname, search } = splitTarget(target);
  const destination = adminRedirect(pathname, search, session);
  if (destination || session.state !== "owner") {
    redirect(destination ?? "/admin/sign-in");
  }
  return session.owner;
}

/**
 * Server guard for `/admin/sign-in` and `/admin/sign-in/code` (ADM-005, ADM-006): redirects signed-in owners
 * away, or `/admin/sign-in/code` without a pending challenge back to `/admin/sign-in`.
 */
export async function requireSignInPage(): Promise<{
  state: "signed_out" | "two_factor_pending";
}> {
  const requestHeaders = await adminRequestHeaders();
  const session = await resolveAdminSession(requestHeaders);
  const target = requestHeaders.get(ADMIN_PATH_HEADER) ?? "/admin/sign-in";
  const { pathname, search } = splitTarget(target);
  const destination = adminRedirect(pathname, search, session);
  if (destination) redirect(destination);
  if (session.state === "owner") redirect("/admin");
  return { state: session.state };
}
