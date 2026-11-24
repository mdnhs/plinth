// Minimal client for the Figma desktop MCP server (Dev Mode MCP, http://127.0.0.1:3845/mcp).
// Uses node:http rather than fetch: fetch (undici) aborts a response body after 300 s, and
// get_design_context can take minutes on a large file.
import http from "node:http";

const URL_DEFAULT = "http://127.0.0.1:3845/mcp";
/** Default per-call timeout, just under the 300 s that tool runners allow. */
export const DEFAULT_TIMEOUT_MS = 290_000;

export class FigmaTimeoutError extends Error {
  constructor(name, ms) {
    super(`Figma tool ${name} did not answer within ${Math.round(ms / 1000)} s`);
    this.name = "FigmaTimeoutError";
  }
}

function post(url, body, sessionId, timeoutMs, label) {
  return new Promise((resolve, reject) => {
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(sessionId ? { "mcp-session-id": sessionId } : {}),
    };
    const req = http.request(url, { method: "POST", headers }, (res) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (text += chunk));
      res.on("end", () => {
        clearTimeout(timer);
        let data;
        for (const line of text.split("\n"))
          if (line.startsWith("data:")) data = JSON.parse(line.slice(5));
        if (!data && text.trim().startsWith("{")) data = JSON.parse(text);
        resolve({ sessionId: res.headers["mcp-session-id"], data });
      });
    });
    const timer = setTimeout(() => {
      req.destroy();
      reject(new FigmaTimeoutError(label, timeoutMs));
    }, timeoutMs);
    req.on("error", (error) => {
      clearTimeout(timer);
      reject(
        error.code === "ECONNREFUSED"
          ? new Error(
              "Figma desktop MCP is not reachable. Is Figma open with Dev Mode MCP enabled?",
            )
          : error,
      );
    });
    req.end(JSON.stringify(body));
  });
}

export class FigmaRateLimitError extends Error {
  constructor(message) {
    super(message);
    this.name = "FigmaRateLimitError";
  }
}

/**
 * The rate-limit text in any content item, or null. The local MCP returns it as ordinary content
 * ("Rate limit exceeded, please try again tomorrow"), possibly with isError false.
 */
export function rateLimitMessage(content) {
  const hit = content.find((c) => typeof c.text === "string" && /rate limit/i.test(c.text));
  return hit ? hit.text.trim() : null;
}

/** Drops Figma's promotional notes ("IMPORTANT: Inform the user ...") from text content. */
export function stripPromo(text) {
  return text
    .split("\n")
    .filter((line) => !/^IMPORTANT: Inform the user/.test(line.trim()))
    .join("\n")
    .trim();
}

/**
 * Calls one tool and returns the raw MCP content array ({ type: "text", text } or
 * { type: "image", data, mimeType }). Throws FigmaTimeoutError after `timeoutMs`.
 */
export async function callFigmaToolContent(name, args = {}, options = {}) {
  const url = options.url ?? URL_DEFAULT;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const init = await post(
    url,
    {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "plinth-tools", version: "1" },
      },
    },
    undefined,
    30_000,
    "initialize",
  );
  const sessionId = init.sessionId;
  if (!sessionId)
    throw new Error(
      "Figma desktop MCP did not return a session id. Is Figma open with Dev Mode MCP enabled?",
    );
  await post(url, { jsonrpc: "2.0", method: "notifications/initialized" }, sessionId, 30_000, name);
  const { data } = await post(
    url,
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } },
    sessionId,
    timeoutMs,
    name,
  );
  if (data?.error) throw new Error(`Figma tool ${name} failed: ${data.error.message}`);
  const limited = rateLimitMessage(data?.result?.content ?? []);
  if (limited) throw new FigmaRateLimitError(`Figma tool ${name} failed: ${limited}`);
  if (data?.result?.isError)
    throw new Error(`Figma tool ${name} failed: ${stripPromo(textOf(data.result.content))}`);
  return data?.result?.content ?? [];
}

const textOf = (content) =>
  content
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");

/** Calls one tool on the Figma desktop MCP server (Dev Mode must be enabled, the file open). */
export async function callFigmaTool(name, args = {}, url = URL_DEFAULT) {
  return textOf(await callFigmaToolContent(name, args, { url }));
}
