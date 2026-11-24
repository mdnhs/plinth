// Compact summary of one Figma node from the local desktop MCP.
// Run: pnpm figma:node <nodeId>     e.g. pnpm figma:node 59:366
// Calls get_metadata (size, children), get_variable_defs (tokens and text styles) and
// get_design_context (classes per layer: layout, fills, strokes, radius, effects, text), prints the
// summary, and saves the raw results to .superpowers/figma/<nodeId>.txt (git-ignored).
// get_design_context can be very slow; it is given 290 s and the summary is printed without it.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { callFigmaToolContent, stripPromo } from "./mcp-client.mjs";

const NODE = /^\d+[:-]\d+$/;

const attrs = (tag) =>
  Object.fromEntries([...tag.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));

/** Metadata XML -> "frame Box 87:665 · 320×44 at (0, 24)" lines, indented by depth. */
export function summarizeMetadata(xml) {
  const lines = [];
  let depth = 0;
  for (const [tag, close, kind, rest] of xml.matchAll(/<(\/)?([a-z-]+)([^>]*?)\/?>/g)) {
    if (close) {
      depth--;
      continue;
    }
    const a = attrs(rest);
    if (a.id) {
      const hidden = a.hidden === "true" ? " (hidden)" : "";
      const at = depth === 0 ? "" : ` at (${a.x}, ${a.y})`;
      lines.push(
        `${"  ".repeat(depth)}${kind} ${a.name ?? ""} ${a.id} · ${a.width}×${a.height}${at}${hidden}`,
      );
    }
    if (!tag.endsWith("/>")) depth++;
  }
  return lines;
}

/** get_variable_defs JSON -> sorted "name = value" lines (text styles shortened). */
export function summarizeVariables(text) {
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  if (!json) return [];
  const defs = JSON.parse(json);
  return Object.entries(defs)
    .map(([name, value]) => {
      const font = /^Font\((.*)\)$/.exec(value);
      const shown = font
        ? font[1]
            .replace(/family: "([^"]+)"/, "$1")
            .replace(/style: [^,]+, /, "")
            .replace(/(size|weight|lineHeight|letterSpacing): /g, "$1 ")
        : value;
      return `${name.replace(/^var\((--[^)]+)\)$/, "$1")} = ${shown}`;
    })
    .sort();
}

const GROUPS = [
  ["size", /^(w|h|size|min-w|min-h|max-w|max-h)-/],
  [
    "layout",
    /^(flex|inline-flex|grid|block|items-|justify-|content-|gap|p[xytrbl]?-|self-|shrink|grow|basis-|relative|absolute|overflow)/,
  ],
  ["fill", /^bg-/],
  ["stroke", /^(border|outline)/],
  ["radius", /^rounded/],
  ["effect", /^(shadow|opacity|blur|backdrop)/],
  ["text", /^(text-|font-|leading-|tracking-|whitespace|not-italic|uppercase)/],
];

/** Groups one element's Tailwind classes into size/layout/fill/stroke/radius/effect/text. */
export function groupClasses(className) {
  const groups = {};
  for (const cls of className.split(/\s+/).filter(Boolean)) {
    const group = GROUPS.find(([, re]) => re.test(cls))?.[0] ?? "other";
    (groups[group] ??= []).push(cls);
  }
  return groups;
}

/** get_design_context code -> one block per element that carries data-node-id. */
export function summarizeDesignContext(code) {
  const lines = [];
  for (const [tag] of code.matchAll(/<[a-zA-Z][^<>]*data-node-id="[^"]+"[^<>]*>/g)) {
    const a = attrs(tag);
    const name = a["data-name"] ? ` ${a["data-name"]}` : "";
    lines.push(`${a["data-node-id"]}${name}`);
    const groups = groupClasses(a.className ?? a.class ?? "");
    for (const [group, classes] of Object.entries(groups))
      lines.push(`  ${group.padEnd(6)} ${classes.join(" ")}`);
  }
  return lines;
}

/** The printed summary. `design` is the get_design_context text or an Error. */
export function formatSummary({ nodeId, metadata, variables, design }) {
  const out = [`Figma node ${nodeId}`, "", "Structure (get_metadata)"];
  out.push(...summarizeMetadata(metadata).map((l) => `  ${l}`));
  out.push("", "Tokens and text styles (get_variable_defs)");
  if (variables instanceof Error) out.push(`  unavailable: ${variables.message}`);
  else {
    const vars = summarizeVariables(variables);
    out.push(...(vars.length ? vars.map((l) => `  ${l}`) : ["  (none)"]));
  }
  out.push("", "Layers (get_design_context)");
  if (design instanceof Error) out.push(`  unavailable: ${design.message}`);
  else {
    const layers = summarizeDesignContext(design);
    out.push(
      ...(layers.length ? layers.map((l) => `  ${l}`) : ["  (no layers with data-node-id)"]),
    );
  }
  return out.join("\n");
}

/** Write the raw file unless it already exists and this run lost a section (timeout, rate limit). */
export function shouldWriteRaw(exists, sections) {
  return !exists || sections.every((s) => !(s instanceof Error));
}

async function main(root, nodeId) {
  if (!nodeId || !NODE.test(nodeId)) {
    console.error("usage: pnpm figma:node <nodeId>   (e.g. 59:366)");
    process.exitCode = 2;
    return;
  }
  nodeId = nodeId.replace("-", ":");
  const text = async (name, extra = {}) =>
    stripPromo(
      (await callFigmaToolContent(name, { nodeId, ...extra }))
        .filter((c) => c.type === "text")
        .map((c) => c.text)
        .join("\n"),
    );
  // Optional sections degrade to an Error (timeout, Figma rate limit) instead of aborting the summary.
  const optional = (promise) => promise.catch((error) => error);
  const metadata = await text("get_metadata");
  const variables = await optional(text("get_variable_defs"));
  console.error("get_design_context can take minutes (timeout 290 s) ...");
  const design = await optional(
    text("get_design_context", {
      clientLanguages: "typescript,css",
      clientFrameworks: "react,nextjs",
    }),
  );
  const dir = join(root, ".superpowers", "figma");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${nodeId.replace(":", "-")}.txt`);
  const raw = [
    `# get_metadata\n${metadata}`,
    `# get_variable_defs\n${variables instanceof Error ? `(${variables.message})` : variables}`,
    `# get_design_context\n${design instanceof Error ? `(${design.message})` : design}`,
  ];
  console.log(formatSummary({ nodeId, metadata, variables, design }));
  if (shouldWriteRaw(existsSync(file), [metadata, variables, design])) {
    writeFileSync(file, raw.join("\n\n") + "\n");
    console.log(`\nRaw results: ${file}`);
  } else
    console.log(`\nKept the earlier complete raw results in ${file} (this run was incomplete).`);
}

// Main guard by file name, like the other scripts/figma tools (no import.meta). The file is ESM; it
// is imported by Vitest only, never by Playwright.
if (process.argv[1] && basename(process.argv[1]) === "node-tool.mjs") {
  main(resolve(process.argv[1], "..", "..", ".."), process.argv[2]).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
