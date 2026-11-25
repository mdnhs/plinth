import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CASE_LINE = /^\s*-\s+\*\*([A-Z][A-Z0-9]*-\d{3})\*\*/;
const SKIPPED = /\b(?:it|test|describe)\.(?:skip|skipIf|todo|fixme)\b|\bx(?:it|test|describe)\b/;
const DEFAULT_SUFFIXES = [".test.ts", ".test.tsx", ".spec.ts"];
const IGNORED_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "coverage",
  "playwright-report",
  "test-results",
]);

async function walk(root, keep) {
  const found = [];
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return found;
  }
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) found.push(...(await walk(path, keep)));
    } else if (keep(entry.name)) {
      found.push(path);
    }
  }
  return found;
}

const DELIVERED_LINE = /^\**\s*Delivered:\s*(.+?)\s*\**\s*$/im;
const ID = /^([A-Z][A-Z0-9]*)-(\d{3})$/;

/** Parses `EXP-001..EXP-003, EXP-007` into the listed ids. */
function parseDelivered(list) {
  const ids = new Set();
  for (const part of list
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)) {
    const [from, to = from] = part.split("..").map((p) => p.trim());
    const a = ID.exec(from);
    const b = ID.exec(to);
    if (!a || !b || a[1] !== b[1] || Number(b[2]) < Number(a[2])) {
      throw new Error(`Bad Delivered entry: ${part}`);
    }
    for (let n = Number(a[2]); n <= Number(b[2]); n++)
      ids.add(`${a[1]}-${String(n).padStart(3, "0")}`);
  }
  return ids;
}

/**
 * Every case id declared in a spec.md (lines like `- **EXP-001** ...`) must appear
 * as `[EXP-001]` in a test that is not skipped. Returns the uncovered cases.
 *
 * Specs marked `Status: done` are enforced whole. Draft and in-progress specs are skipped, except the
 * cases named in a `**Delivered: EXP-001..EXP-009, EXP-012**` line (delivered by an earlier phase while
 * the rest of the feature is still being built). `includeInProgress` audits every spec as if it were done.
 */
export async function findUncovered({
  specRoot,
  testRoots,
  testFileSuffixes = DEFAULT_SUFFIXES,
  includeInProgress = false,
}) {
  const specFiles = await walk(specRoot, (name) => name === "spec.md");
  const declared = new Map();
  const duplicates = new Set();
  for (const file of specFiles) {
    const content = await readFile(file, "utf8");
    const unfinished = /^\**\s*Status:\s*(draft|in[ -]progress)/im.test(content);
    const deliveredLine = DELIVERED_LINE.exec(content)?.[1];
    const delivered = deliveredLine ? parseDelivered(deliveredLine) : new Set();
    if (unfinished && !includeInProgress && !delivered.size) continue;
    const inSpec = new Set();
    for (const line of content.split("\n")) {
      const id = CASE_LINE.exec(line)?.[1];
      if (!id) continue;
      inSpec.add(id);
      if (unfinished && !includeInProgress && !delivered.has(id)) continue;
      if (declared.has(id)) duplicates.add(id);
      else declared.set(id, file);
    }
    const unknown = [...delivered].filter((id) => !inSpec.has(id));
    if (unknown.length) {
      throw new Error(`Delivered ids not declared in ${file}: ${unknown.sort().join(", ")}`);
    }
  }
  if (duplicates.size) {
    throw new Error(`Duplicate spec case ids: ${[...duplicates].sort().join(", ")}`);
  }

  const covered = new Set();
  for (const root of testRoots) {
    const files = await walk(root, (name) => testFileSuffixes.some((s) => name.endsWith(s)));
    for (const file of files) {
      const lines = (await readFile(file, "utf8")).split("\n");
      lines.forEach((line, index) => {
        const previous = lines[index - 1] ?? "";
        // A skip counts on the same line, or on the line that opens the call (`it.skip(` then the title).
        const skipped =
          SKIPPED.test(line) || (previous.trimEnd().endsWith("(") && SKIPPED.test(previous));
        if (skipped) return;
        for (const match of line.matchAll(/\[([A-Z][A-Z0-9]*-\d{3})\]/g)) covered.add(match[1]);
      });
    }
  }

  return [...declared]
    .filter(([id]) => !covered.has(id))
    .map(([id, spec]) => ({ id, spec }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  try {
    const missing = await findUncovered({
      specRoot: join(root, "docs/features"),
      testRoots: [join(root, "src"), join(root, "e2e"), join(root, "tests"), join(root, "scripts")],
      // One-off audit: `node scripts/check-spec-coverage.mjs --include-in-progress` (not used by `pnpm verify`).
      includeInProgress: process.argv.includes("--include-in-progress"),
    });
    if (missing.length) {
      for (const m of missing)
        console.error(`✗ ${m.id} has no passing-eligible test (spec: ${m.spec})`);
      process.exit(1);
    }
    console.log("spec coverage ok");
  } catch (error) {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  }
}
