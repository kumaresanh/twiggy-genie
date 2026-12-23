export const CLIENTS = ["Claude", "Claude Code", "Cursor", "VS Code", "MCP Inspector"] as const;
export type Client = (typeof CLIENTS)[number];

interface Setup {
  steps: string;
  /** What to paste, each with its label. */
  values: [label: string, value: string][];
}

/** How each assistant takes a server address and a token. None of them needs an extra program. */
export function setup(client: Client, url: string, token: string): Setup {
  const Authorization = `Bearer ${token}`;
  const server = { url, headers: { Authorization } };
  const json = (config: object) => JSON.stringify(config, null, 2);
  const byHand: Setup["values"] = [
    ["Server URL", url],
    ["Value of the Authorization header", Authorization],
  ];
  switch (client) {
    case "Claude":
      return {
        steps:
          "On claude.ai or in the desktop app open Settings, then Connectors, then Add custom connector. Name it Twiggy, paste the URL, and add a request header named Authorization.",
        values: byHand,
      };
    case "Claude Code":
      return {
        steps: "Run this once in a terminal.",
        values: [
          [
            "Command",
            `claude mcp add --transport http twiggy ${url} --header "Authorization: ${Authorization}"`,
          ],
        ],
      };
    case "Cursor":
      return {
        steps: "Add this to your own mcp.json, not to one that you share in a project.",
        values: [["mcp.json", json({ mcpServers: { twiggy: server } })]],
      };
    case "VS Code":
      return {
        steps: "Run “MCP: Open User Configuration” and add this.",
        values: [["mcp.json", json({ servers: { twiggy: { type: "http", ...server } } })]],
      };
    case "MCP Inspector":
      return {
        steps: "Run this and choose Streamable HTTP.",
        values: [["Command", "npx @modelcontextprotocol/inspector"], ...byHand],
      };
  }
}
