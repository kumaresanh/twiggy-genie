import { type Database, schema } from "@twiggy/database";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

/** Email and password login. BETTER_AUTH_SECRET and BETTER_AUTH_URL are read from the environment. */
export function createAuth(db: Database) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
