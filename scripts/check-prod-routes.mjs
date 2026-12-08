// Reads the production build output (.next, written by `pnpm build`) and fails if
// 1. a dev-only page (/dev/...) ships any prerendered content (DSN-009), or
// 2. a public route lost its prerendered static shell (SET-010): the home route `/` must be in the prerender
//    manifest with HTML, and no file of the public (site) route group may read request data (cookies(),
//    headers(), the cookie theme) or opt out of the shell with `instant = false`.
// Run after `pnpm build`: node scripts/check-prod-routes.mjs
//
// The gallery's page.tsx calls notFound() when isProduction, and the (dev) root layout is request-bound, so
// Next still lists /dev/components as a route but renders nothing for it at build time; at request time
// it answers 404 (asserted by e2e/gallery-production.spec.ts against the running production server).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const next = join(process.cwd(), ".next");
const MARKERS = ["Component gallery", "data-calibration", 'id="typography"', "data-icon="];

if (!existsSync(join(next, "BUILD_ID"))) {
  console.error("No production build in .next (run pnpm build first).");
  process.exit(2);
}

const problems = [];
const shellProblems = [];
const prerender = JSON.parse(readFileSync(join(next, "prerender-manifest.json"), "utf8"));
for (const [route, info] of Object.entries(prerender.routes ?? {})) {
  if (!route.startsWith("/dev/")) continue;
  if (info.htmlSize > 0)
    problems.push(`${route} is prerendered with ${info.htmlSize} bytes of HTML`);
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else yield path;
  }
}

const appDir = join(next, "server", "app");
for (const file of files(appDir)) {
  if (!/\.(html|rsc|body)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  const hits = MARKERS.filter((m) => text.includes(m));
  if (hits.length)
    problems.push(`${relative(next, file)} contains gallery content (${hits.join(", ")})`);
}

// SET-010: routes that must keep a prerendered static shell. A request-bound root layout (cookies(), headers()
// with `instant = false`) turns them into dynamic routes, which are not in the prerender manifest.
// EXP-068: the Experience list is static; a detail page is a prerendered static shell (layout, navbar) whose role
// renders per request from the tagged cached read (partial prerendering). PRJ-070: the same for Projects. BLG-071: the
// same for the Blog (`/blog` static, a post page a prerendered shell).
// PGS-113: the global 404 (`src/app/global-not-found.tsx`, built as `/_not-found`) and the About, Privacy and Terms
// pages are prerendered too. MSG-076: the Contact page is static too (its form reads ?step in the browser only).
const STATIC_SHELL_ROUTES = [
  "/",
  "/experience",
  "/projects",
  "/blog",
  "/_not-found",
  "/about",
  "/privacy",
  "/terms",
  "/contact",
];
const PARTIAL_SHELL_ROUTES = ["/experience/[slug]", "/projects/[slug]", "/blog/[slug]"];
for (const route of STATIC_SHELL_ROUTES) {
  const info = prerender.routes?.[route];
  if (!info) shellProblems.push(`${route} is not prerendered (dynamic, no static shell)`);
  else if (!(info.htmlSize > 0)) shellProblems.push(`${route} is prerendered without HTML`);
}

for (const route of PARTIAL_SHELL_ROUTES) {
  const info = prerender.dynamicRoutes?.[route];
  if (!info) shellProblems.push(`${route} has no prerendered shell (fully dynamic)`);
  else if (info.renderingMode !== "PARTIALLY_STATIC" || !(info.htmlSize > 0))
    shellProblems.push(`${route} is not a partially static route with a prerendered shell`);
}

// SET-010, source side: the public route group never reads request data. Catches it with a clear message even
// before the build would make the route dynamic.
const REQUEST_BOUND = [
  [/\bcookies\s*\(/, "cookies()"],
  [/\bheaders\s*\(/, "headers()"],
  [/\bdraftMode\s*\(/, "draftMode()"],
  [/\bgetRequestTheme\b/, "getRequestTheme (cookie theme)"],
  [/export\s+const\s+instant\s*=\s*false/, "instant = false"],
];
/** Drops block and line comments, so prose such as "no cookies() here" is not a finding ("://" is kept). */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

const siteDir = join(process.cwd(), "src", "app", "(site)");
// PGS-113: the global 404 and the not-found content it shares with the (site) group render outside that folder.
const NOT_FOUND_FILES = ["global-not-found.tsx", join("_root", "not-found-page.tsx")]
  .map((file) => join(process.cwd(), "src", "app", file))
  .filter((file) => existsSync(file));
if (existsSync(siteDir)) {
  for (const file of [...files(siteDir), ...NOT_FOUND_FILES]) {
    if (!/\.(ts|tsx)$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
    const text = stripComments(readFileSync(file, "utf8"));
    for (const [pattern, label] of REQUEST_BOUND)
      if (pattern.test(text))
        shellProblems.push(
          `${relative(process.cwd(), file)} uses ${label} in the public layout group`,
        );
  }
} else {
  shellProblems.push("src/app/(site) is missing (the public root layout lives there)");
}

if (problems.length)
  console.error(`Dev gallery leaks into the production build:\n${problems.join("\n")}`);
if (shellProblems.length)
  console.error(`Public routes are not cacheable (SET-010):\n${shellProblems.join("\n")}`);
if (problems.length || shellProblems.length) process.exit(1);
console.log("OK: no prerendered /dev content in .next");
console.log(
  `OK: static shell prerendered for ${[...STATIC_SHELL_ROUTES, ...PARTIAL_SHELL_ROUTES].join(", ")}`,
);
