import { availableModels, createGenie, withFallback } from "@twiggy/agent";
import { type Commerce, createCommerce } from "@twiggy/commerce";
import { connectDatabase, type Database } from "@twiggy/database";
import { createMcpEndpoint } from "@twiggy/mcp-server";
import { type Auth, createAuth } from "./auth";

interface Services {
  db: Database;
  commerce: Commerce;
  mcp: ReturnType<typeof createMcpEndpoint>;
  auth: Auth;
  genie: ReturnType<typeof createGenie>;
  /** Searches, takes a pick from the list and orders, all in code. */
  genieWithoutAi: ReturnType<typeof createGenie>;
}

async function start(): Promise<Services> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See apps/web/.env.example.");
  const { db } = await connectDatabase(url);
  const commerce = createCommerce(db);
  const { GROQ_API_KEY: groq, GOOGLE_GENERATIVE_AI_API_KEY: google } = process.env;
  return {
    db,
    commerce,
    mcp: createMcpEndpoint(commerce),
    auth: createAuth(db),
    genie: createGenie(withFallback(availableModels({ groq, google }))),
    genieWithoutAi: createGenie(withFallback([])),
  };
}

const shared = globalThis as { twiggyServices?: Promise<Services> };

/** Started by the first request, then shared. On globalThis so a dev reload keeps the connection. */
export function services(): Promise<Services> {
  if (!shared.twiggyServices) {
    const starting = start();
    shared.twiggyServices = starting;
    // A database that was away for a moment must not keep the site down.
    starting.catch(() => {
      if (shared.twiggyServices === starting) delete shared.twiggyServices;
    });
  }
  return shared.twiggyServices;
}
