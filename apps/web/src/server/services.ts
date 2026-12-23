import { type Commerce, createCommerce } from "@twiggy/commerce";
import { connectDatabase, type Database } from "@twiggy/database";
import { createMcpEndpoint } from "@twiggy/mcp-server";
import { type Auth, createAuth } from "./auth";

interface Services {
  db: Database;
  commerce: Commerce;
  mcp: ReturnType<typeof createMcpEndpoint>;
  auth: Auth;
}

async function start(): Promise<Services> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See apps/web/.env.example.");
  const { db } = await connectDatabase(url);
  const commerce = createCommerce(db);
  return { db, commerce, mcp: createMcpEndpoint(commerce), auth: createAuth(db) };
}

const shared = globalThis as { twiggyServices?: Promise<Services> };

/** Started by the first request, then shared. On globalThis so a dev reload keeps the connection. */
export function services(): Promise<Services> {
  shared.twiggyServices ??= start();
  return shared.twiggyServices;
}
