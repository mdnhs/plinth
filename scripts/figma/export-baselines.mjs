// Writes Figma screenshots (local desktop MCP `get_screenshot`, 1x) as Playwright baselines.
// Run: pnpm figma:baselines [name...]   (no names = every manifest entry)
// Reads e2e/figma-baseline/manifest.json: [{ "name": "button-primary", "nodeId": "59:366", "project": "design-system" }]
// (optional "crop": [left, top, width, height] cuts the node box out of an export with shadow bleed)
// and writes e2e/figma-baseline/<project>/<name>.png, which is where `toHaveScreenshot("<name>.png")`
// resolves in that Playwright project (snapshotPathTemplate in playwright.config.ts).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { callFigmaToolContent, rateLimitMessage } from "./mcp-client.mjs";

const NAME = /^[a-z0-9][a-z0-9-]*$/;
const NODE = /^\d+:\d+$/;
const PROJECTS = ["design-system", "desktop-1920", "desktop-1440", "tablet-768", "mobile-390"];
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Validates the manifest text; returns the entries. */
export function parseManifest(text) {
  const data = JSON.parse(text);
  if (!Array.isArray(data))
    throw new Error("manifest must be an array of { name, nodeId, project }");
  const seen = new Set();
  return data.map((entry, i) => {
    const where = `manifest[${i}]`;
    if (typeof entry !== "object" || entry === null) throw new Error(`${where} is not an object`);
    const { name, nodeId, project } = entry;
    if (typeof name !== "string" || !NAME.test(name))
      throw new Error(`${where}.name must be a lowercase file name, got ${JSON.stringify(name)}`);
    if (typeof nodeId !== "string" || !NODE.test(nodeId))
      throw new Error(`${where}.nodeId must look like "59:366", got ${JSON.stringify(nodeId)}`);
    if (!PROJECTS.includes(project))
      throw new Error(`${where}.project must be one of ${PROJECTS.join(", ")}`);
    const key = `${project}/${name}`;
    if (seen.has(key)) throw new Error(`${where}: duplicate baseline ${key}`);
    seen.add(key);
    const { crop } = entry;
    if (crop !== undefined) {
      if (!Array.isArray(crop) || crop.length !== 4 || !crop.every((n) => Number.isInteger(n) && n >= 0))
        throw new Error(`${where}.crop must be [left, top, width, height] in whole px`);
      return { name, nodeId, project, crop };
    }
    return { name, nodeId, project };
  });
}

/** Picks the named entries (all when none are named); unknown names are an error. */
export function selectEntries(entries, names) {
  if (names.length === 0) return entries;
  const unknown = names.filter((n) => !entries.some((e) => e.name === n));
  if (unknown.length) throw new Error(`not in the manifest: ${unknown.join(", ")}`);
  return entries.filter((e) => names.includes(e.name));
}

/** Decodes the first PNG image of an MCP tool result. */
export function imageFromContent(content) {
  const limited = rateLimitMessage(content);
  if (limited) throw new Error(limited);
  const image = content.find((c) => c.type === "image" && typeof c.data === "string");
  if (!image) throw new Error("the Figma result has no image");
  const png = Buffer.from(image.data, "base64");
  if (!png.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error("the Figma image is not a PNG");
  return png;
}

export const baselinePath = (root, entry) =>
  join(root, "e2e", "figma-baseline", entry.project, `${entry.name}.png`);

/** PNG width and height from the IHDR chunk. */
export const pngSize = (png) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

async function main(root, names) {
  const manifest = parseManifest(
    readFileSync(join(root, "e2e", "figma-baseline", "manifest.json"), "utf8"),
  );
  const entries = selectEntries(manifest, names);
  if (entries.length === 0) {
    console.log("manifest.json has no entries; nothing to export.");
    return;
  }
  let failed = 0;
  for (const entry of entries) {
    try {
      let png = imageFromContent(
        await callFigmaToolContent("get_screenshot", { nodeId: entry.nodeId }),
      );
      // `crop` [left, top, width, height]: the node's own box inside an export that includes shadow bleed.
      if (entry.crop) {
        const [left, top, width, height] = entry.crop;
        const { default: sharp } = await import("sharp");
        png = await sharp(png).extract({ left, top, width, height }).png().toBuffer();
      }
      // Reached only with a valid PNG: an error or rate limit above never touches the old baseline.
      const path = baselinePath(root, entry);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, png);
      const { width, height } = pngSize(png);
      console.log(`${entry.project}/${entry.name}.png  ${entry.nodeId}  ${width}x${height}`);
    } catch (error) {
      failed++;
      console.error(`${entry.name} (${entry.nodeId}): ${error.message}`);
    }
  }
  if (failed) process.exitCode = 1;
}

// Main guard by file name, like the other scripts/figma tools (no import.meta). The file is ESM; it
// is imported by Vitest only, never by Playwright.
if (process.argv[1] && basename(process.argv[1]) === "export-baselines.mjs") {
  main(resolve(process.argv[1], "..", "..", ".."), process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
