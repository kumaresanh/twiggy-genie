import { type Database, schema } from "@twiggy/database";
import { sql } from "drizzle-orm";

/** Changes one user can make in a minute, over REST and MCP together. Far above normal use. */
export const CHANGES = { limit: 300, windowMs: 60_000 };

/** New test users from one address, over the evaluation route and the demo login together. */
const TEST_USERS = { limit: 1_000, windowMs: 60 * 60_000 };

/** Vercel sets this header itself, so a visitor cannot choose the address. */
export function addressOf(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Counts in Postgres, so the limit holds across server instances. Returns false when it is used up. */
export async function withinLimit(
  db: Database,
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
  /** How many this request counts for. */
  cost = 1,
): Promise<boolean> {
  const { rateLimits } = schema;
  const now = new Date();
  const resetsAt = new Date(now.getTime() + windowMs);
  const expired = sql`${rateLimits.resetsAt} <= ${now.toISOString()}::timestamptz`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: cost, resetsAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then ${cost}::int else ${rateLimits.count} + ${cost}::int end`,
        resetsAt: sql`case when ${expired} then ${resetsAt.toISOString()}::timestamptz else ${rateLimits.resetsAt} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? cost) <= limit;
}

export const mayCreateTestUser = (db: Database, request: Request) =>
  withinLimit(db, `eval-token:${addressOf(request)}`, TEST_USERS);
