import { type Database, schema } from "@twiggy/database";
import { sql } from "drizzle-orm";

/** Changes one user can make in a minute, over REST and MCP together. Far above normal use. */
export const CHANGES = { limit: 300, windowMs: 60_000 };

/** New test users from one address, over the evaluation route and the demo login together. */
const TEST_USERS = { limit: 200, windowMs: 60 * 60_000 };

/** Vercel sets this header itself, so a visitor cannot choose the address. */
export function addressOf(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Counts in Postgres, so the limit holds across server instances. Returns false when it is used up. */
export async function withinLimit(
  db: Database,
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): Promise<boolean> {
  const { rateLimits } = schema;
  const now = new Date();
  const resetsAt = new Date(now.getTime() + windowMs);
  const expired = sql`${rateLimits.resetsAt} <= ${now.toISOString()}::timestamptz`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetsAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        resetsAt: sql`case when ${expired} then ${resetsAt.toISOString()}::timestamptz else ${rateLimits.resetsAt} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 1) <= limit;
}

export const mayCreateTestUser = (db: Database, request: Request) =>
  withinLimit(db, `eval-token:${addressOf(request)}`, TEST_USERS);
