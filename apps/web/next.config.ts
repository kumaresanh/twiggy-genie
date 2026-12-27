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
        // Another site must not lay our yes button under its own page and catch the click.
        {
          key: "Content-Security-Policy",
          value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
        },
        // Genie listens on this site only, and nothing here needs the camera or the position.
        {
          key: "Permissions-Policy",
          value: "microphone=(self), camera=(), geolocation=(), payment=()",
        },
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
