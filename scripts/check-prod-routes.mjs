// Reads the production build output (.next, written by `pnpm build`) and fails if a dev-only page
// (/dev/...) ships any prerendered content. Run after `pnpm build`: node scripts/check-prod-routes.mjs
//
// The gallery's page.tsx calls notFound() when isProduction, and the root layout is request-bound, so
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

if (problems.length) {
  console.error(`Dev gallery leaks into the production build:\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("OK: no prerendered /dev content in .next");
