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

/**
 * Every case id declared in a spec.md (lines like `- **EXP-001** ...`) must appear
 * as `[EXP-001]` in a test that is not skipped. Returns the uncovered cases.
 */
export async function findUncovered({ specRoot, testRoots, testFileSuffixes = DEFAULT_SUFFIXES }) {
  const specFiles = await walk(specRoot, (name) => name === "spec.md");
  const declared = new Map();
  const duplicates = new Set();
  for (const file of specFiles) {
    const content = await readFile(file, "utf8");
    // Only specs marked "Status: done" are enforced; draft and in-progress specs are skipped.
    if (/^\**\s*Status:\s*(draft|in[ -]progress)/im.test(content)) continue;
    for (const line of content.split("\n")) {
      const id = CASE_LINE.exec(line)?.[1];
      if (!id) continue;
      if (declared.has(id)) duplicates.add(id);
      else declared.set(id, file);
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
