const URL_DEFAULT = "http://127.0.0.1:3845/mcp";
const HEADERS = {
  "Content-Type": "application/json",
  Accept: "application/json, text/event-stream",
};

async function post(url, body, sessionId) {
  const response = await fetch(url, {
    method: "POST",
    headers: sessionId ? { ...HEADERS, "mcp-session-id": sessionId } : HEADERS,
    body: JSON.stringify(body),
  });
  const text = await response.text();
  let data;
  for (const line of text.split("\n"))
    if (line.startsWith("data:")) data = JSON.parse(line.slice(5));
  return { sessionId: response.headers.get("mcp-session-id"), data };
}

/** Calls one tool on the Figma desktop MCP server (Dev Mode must be enabled, the file open). */
export async function callFigmaTool(name, args = {}, url = URL_DEFAULT) {
  const init = await post(url, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "plinth-tools", version: "1" },
    },
  });
  const sessionId = init.sessionId;
  if (!sessionId)
    throw new Error(
      "Figma desktop MCP did not return a session id. Is Figma open with Dev Mode MCP enabled?",
    );
  await post(url, { jsonrpc: "2.0", method: "notifications/initialized" }, sessionId);
  const { data } = await post(
    url,
    { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name, arguments: args } },
    sessionId,
  );
  if (data?.error) throw new Error(`Figma tool ${name} failed: ${data.error.message}`);
  return (data?.result?.content ?? []).map((c) => c.text ?? "").join("\n");
}
