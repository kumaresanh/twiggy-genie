import { type Database, schema } from "@twiggy/database";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { withinLimit } from "./rate-limit";

/** The site's public address, for logins and the links of group orders. Vercel provides its own, so only other hosts need BETTER_AUTH_URL. */
export function siteUrl(): string | undefined {
  const { BETTER_AUTH_URL, VERCEL_PROJECT_PRODUCTION_URL: vercel } = process.env;
  return BETTER_AUTH_URL || (vercel && `https://${vercel}`);
}

/** The library sets no length limit, so one name could otherwise fill the database. */
const shortNames = async (user: { name?: string | undefined }) => ({
  data: { ...user, ...(user.name && { name: user.name.slice(0, 80) }), image: null },
});

/** Email and password login. BETTER_AUTH_SECRET is read from the environment. */
export function createAuth(db: Database) {
  const baseURL = siteUrl();
  return betterAuth({
    ...(baseURL && { baseURL }),
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    emailAndPassword: { enabled: true, minPasswordLength: 8 },
    databaseHooks: { user: { create: { before: shortNames }, update: { before: shortNames } } },
    rateLimit: {
      customRules: { "/sign-in/email": { window: 60, max: 8 } },
      // In Postgres, so guessing a password is limited over all server instances together.
      customStorage: {
        async consume(key, { window, max }) {
          const allowed = await withinLimit(db, `auth:${key}`, {
            limit: max,
            windowMs: window * 1_000,
          });
          return { allowed, retryAfter: allowed ? null : window };
        },
      },
    },
    telemetry: { enabled: false },
  });
}

export type Auth = ReturnType<typeof createAuth>;
