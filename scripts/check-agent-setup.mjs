import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const problems = [];

const requiredDeny = [
  "Read(./.next/**)",
  "Read(./node_modules/**)",
  "Read(./coverage/**)",
  "Read(./playwright-report/**)",
  "Read(./test-results/**)",
  "Read(./.vercel/**)",
];

const settingsPath = resolve(root, ".claude/settings.json");
if (!existsSync(settingsPath)) {
  problems.push(".claude/settings.json is missing");
} else {
  try {
    const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
    const deny = settings?.permissions?.deny ?? [];
    for (const rule of requiredDeny) {
      if (!deny.includes(rule)) problems.push(`settings.json deny is missing ${rule}`);
    }
  } catch {
    problems.push(".claude/settings.json is not valid JSON");
  }
}

for (const link of [".claude/docs", ".claude/superpowers"]) {
  const p = resolve(root, link);
  try {
    if (!lstatSync(p).isSymbolicLink()) problems.push(`${link} is not a symlink`);
    else realpathSync(p);
  } catch {
    problems.push(`${link} is missing or its target does not exist`);
  }
}

if (!existsSync(resolve(root, "CLAUDE.md"))) problems.push("CLAUDE.md is missing");

const ignorePath = resolve(root, ".gitignore");
if (!existsSync(ignorePath)) {
  problems.push(".gitignore is missing");
} else {
  const lines = readFileSync(ignorePath, "utf8")
    .split("\n")
    .map((l) => l.trim());
  const has = (name) => lines.some((l) => l === name || l === `/${name}` || l === `${name}/`);
  for (const name of [
    ".next",
    "node_modules",
    ".vercel",
    "coverage",
    "playwright-report",
    "test-results",
  ]) {
    if (!has(name)) problems.push(`.gitignore does not list ${name}`);
  }
  if (!lines.some((l) => l.startsWith(".env")))
    problems.push(".gitignore does not ignore .env files");
  if (!lines.includes("!.env.example"))
    problems.push(".gitignore must keep .env.example (!.env.example)");
}

if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log("agent setup ok");
