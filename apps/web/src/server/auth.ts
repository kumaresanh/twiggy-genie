import { type Database, schema } from "@twiggy/database";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

/** The site's public address. Vercel provides its own, so only other hosts need BETTER_AUTH_URL. */
function siteUrl(): string | undefined {
  const { BETTER_AUTH_URL, VERCEL_PROJECT_PRODUCTION_URL: vercel } = process.env;
  return BETTER_AUTH_URL || (vercel && `https://${vercel}`);
}

/** Email and password login. BETTER_AUTH_SECRET is read from the environment. */
export function createAuth(db: Database) {
  const baseURL = siteUrl();
  return betterAuth({
    ...(baseURL && { baseURL }),
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
