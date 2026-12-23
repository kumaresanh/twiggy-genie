import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const repositoryRoot = fileURLToPath(new URL("../..", import.meta.url));

export default {
  transpilePackages: [
    "@twiggy/agent",
    "@twiggy/commerce",
    "@twiggy/core",
    "@twiggy/database",
    "@twiggy/mcp-server",
  ],
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  turbopack: { root: repositoryRoot },
  outputFileTracingRoot: repositoryRoot,
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
    {
      // Browser-based MCP clients call from other origins. This is safe because /mcp reads only the
      // bearer token and never a cookie.
      source: "/mcp",
      headers: [
        { key: "Access-Control-Allow-Origin", value: "*" },
        { key: "Access-Control-Allow-Methods", value: "GET, POST, DELETE, OPTIONS" },
        { key: "Access-Control-Allow-Headers", value: "*, Authorization" },
        { key: "Access-Control-Expose-Headers", value: "WWW-Authenticate" },
      ],
    },
  ],
} satisfies NextConfig;
