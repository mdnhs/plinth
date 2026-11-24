import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { callFigmaTool } from "./mcp-client.mjs";

const FILE_KEY = "bzm1eqfWbHOL4v1d5t1ezK";
const TAGS = { frame: "F", section: "S", symbol: "C", component: "C", instance: "I" };

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

/** Lists every container node (frame, section, component, instance) of one page's metadata XML. */
export function renderNodeIndex(xml) {
  const lines = [];
  let pageId = "";
  let pageName = "";
  for (const line of xml.split("\n")) {
    const match = /^(\s*)<([\w-]+)\b([^>]*)>?/.exec(line);
    if (!match || line.trim().startsWith("</")) continue;
    const [, indent, tag, attrs] = match;
    const attr = (key) => new RegExp(`\\b${key}="([^"]*)"`).exec(attrs)?.[1];
    if (tag === "canvas") {
      pageId = attr("id") ?? "";
      pageName = decode(attr("name") ?? "");
      continue;
    }
    if (!(tag in TAGS)) continue;
    const width = attr("width");
    const height = attr("height");
    const size =
      width && height ? ` — ${Math.round(Number(width))}×${Math.round(Number(height))}` : "";
    const depth = Math.max(0, indent.length / 2 - 1);
    lines.push(
      `${"  ".repeat(depth)}- ${TAGS[tag]} \`${attr("id")}\` ${decode(attr("name") ?? "")}${size}`,
    );
  }
  return { lines, count: lines.length, pageId, pageName };
}

const slug = (name) =>
  name
    .replace(/[^\p{L}\p{N}\s&·-]/gu, "")
    .replace(/&/g, "and")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const template = `Link template: \`https://www.figma.com/design/${FILE_KEY}/Plinth?node-id=<id with ":" replaced by "-">\`. Legend: \`F\` frame, \`S\` section, \`C\` component (symbol), \`I\` instance; indentation shows nesting; sizes are width × height in px.`;

async function main() {
  const out = resolve("docs/figma-design");
  await mkdir(join(out, "nodes"), { recursive: true });
  const pageList = await callFigmaTool("get_metadata", {});
  const pages = [...pageList.matchAll(/^- (\d+:\d+): (.+)$/gm)]
    .map(([, id, name]) => ({ id, name: name.trim() }))
    .filter((p) => slug(p.name));
  const rows = [];
  let total = 0;
  for (const page of pages) {
    const { lines, count, pageId } = renderNodeIndex(
      await callFigmaTool("get_metadata", { nodeId: page.id }),
    );
    const file = slug(page.name);
    const title = page.name.replace(/^[^\p{L}\p{N}]+/u, "");
    const date = new Date().toISOString().slice(0, 10);
    await writeFile(
      join(out, "nodes", `${file}.md`),
      `# Figma nodes: ${title}\n\nPage node \`${pageId}\` ([open](https://www.figma.com/design/${FILE_KEY}/Plinth?node-id=${pageId.replace(":", "-")})). ${count} container nodes. Snapshot taken ${date} via the local Figma desktop MCP.\n\n${template}\n\n${lines.join("\n")}\n`,
    );
    rows.push(`| ${title} | [\`nodes/${file}.md\`](nodes/${file}.md) | \`${pageId}\` | ${count} |`);
    total += count;
  }
  await writeFile(
    join(out, "README.md"),
    `# Figma design reference\n\nEverything extracted from the Plinth Figma file (\`${FILE_KEY}\`).\n\n- [\`analysis.md\`](analysis.md): written analysis (structure, design tokens, feature-wise clickable node links).\n- \`nodes/\`: the complete node index, one file per Figma page. Every container node (frame, section, component, instance) at every nesting depth, with id and size. Text, shapes and vectors are not listed.\n\n${template}\n\n| Figma page | File | Page node | Nodes |\n|---|---|---|---|\n${rows.join("\n")}\n\nTotal: ${total} nodes. The files are large; search them with \`grep\` instead of reading them whole.\n`,
  );
  console.log(`Wrote ${pages.length} pages, ${total} nodes to docs/figma-design`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  });
}
