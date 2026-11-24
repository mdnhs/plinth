import { existsSync, readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const expected = {
  "next-devtools": { command: "npx", args: ["-y", "next-devtools-mcp@latest"] },
  shadcn: { command: "npx", args: ["shadcn@latest", "mcp"] },
  "chrome-devtools": { command: "npx", args: ["-y", "chrome-devtools-mcp@latest"] },
  "figma-desktop": { type: "http", url: "http://127.0.0.1:3845/mcp" },
};

const problems = [];
if (!existsSync(".mcp.json")) {
  problems.push(".mcp.json is missing");
} else {
  let servers = {};
  try {
    servers = JSON.parse(readFileSync(".mcp.json", "utf8")).mcpServers ?? {};
  } catch {
    problems.push(".mcp.json is not valid JSON");
  }
  for (const [name, config] of Object.entries(expected)) {
    if (!isDeepStrictEqual(servers[name], config))
      problems.push(`mcpServers.${name} is missing or differs from the expected config`);
  }
  for (const name of Object.keys(servers)) {
    if (!(name in expected)) problems.push(`unexpected MCP server "${name}"`);
  }
}
if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`);
  process.exit(1);
}
console.log("mcp config ok");
