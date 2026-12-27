import { createHash, randomBytes, randomUUID } from "node:crypto";
import { type Approval, DomainError, type ProfileInput, rupees } from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { and, desc, eq, gt, sql } from "drizzle-orm";
import type { Context } from "../context.ts";
import { saveProfile } from "../profiles/service.ts";

const DAY_MS = 24 * 60 * 60 * 1_000;
const USER_TOKEN_DAYS = 30;
const EVAL_TOKEN_DAYS = 1;

const { accessTokens, orders } = schema;

/** Who speaks for the user. It decides what may happen, and it is kept with each order. */
export interface Access {
  via: Approval["via"];
  canOrder: boolean;
  token: { id: string; name: string; spendingLimit: number | null } | null;
}

/** What the user of a new token allows. */
interface Rights {
  canOrder?: boolean | undefined;
  spendingLimit?: number | null | undefined;
}

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

async function issue(
  db: Database,
  userId: string,
  name: string,
  now: Date,
  days: number,
  { canOrder = true, spendingLimit = null }: Rights = {},
) {
  const token = `twg_${randomBytes(32).toString("base64url")}`;
  const expiresAt = new Date(now.getTime() + days * DAY_MS);
  const id = randomUUID();
  await db
    .insert(accessTokens)
    .values({ id, userId, name, tokenHash: hash(token), expiresAt, canOrder, spendingLimit });
  return {
    id,
    name,
    token,
    expires_at: expiresAt.toISOString(),
    can_order: canOrder,
    spending_limit: spendingLimit,
    spent: 0,
  };
}

/** The token itself is returned once here and never stored. */
export function issueAccessToken(
  { db, now }: Context,
  userId: string,
  name: string,
  rights?: Rights,
) {
  return issue(db, userId, name, now(), USER_TOKEN_DAYS, rights);
}

export async function resolveAccessToken({ db, now }: Context, token: string) {
  const [found] = await db
    .select()
    .from(accessTokens)
    .where(and(eq(accessTokens.tokenHash, hash(token)), gt(accessTokens.expiresAt, now())));
  if (!found) return null;
  const { id, name, userId, expiresAt, canOrder, spendingLimit } = found;
  const access: Access = { via: "assistant", canOrder, token: { id, name, spendingLimit } };
  return { userId, expiresAt, access };
}

/** Cancelled orders cost nothing. */
const spent = sql<number>`coalesce(sum(${orders.total}) filter (where ${orders.cancelledAt} is null), 0)::int`;

/** The cart lock makes two orders of one user wait for each other, so the sum is always right. */
export async function assertWithinLimit(tx: Database, { token }: Access, total: number) {
  if (!token || token.spendingLimit === null) return;
  const [used] = await tx.select({ spent }).from(orders).where(eq(orders.accessTokenId, token.id));
  const left = token.spendingLimit - (used?.spent ?? 0);
  if (total <= left) return;
  throw new DomainError(
    "OVER_SPENDING_LIMIT",
    `This order is ${rupees(total)}, and “${token.name}” may still spend ${rupees(Math.max(0, left))} of its ${rupees(token.spendingLimit)}. The user can place it on the Twiggy website.`,
  );
}

export async function listAccessTokens({ db }: Context, userId: string) {
  const rows = await db
    .select({
      id: accessTokens.id,
      name: accessTokens.name,
      expiresAt: accessTokens.expiresAt,
      can_order: accessTokens.canOrder,
      spending_limit: accessTokens.spendingLimit,
      spent,
    })
    .from(accessTokens)
    .leftJoin(orders, eq(orders.accessTokenId, accessTokens.id))
    .where(eq(accessTokens.userId, userId))
    .groupBy(accessTokens.id)
    .orderBy(desc(accessTokens.createdAt));
  return rows.map(({ expiresAt, ...row }) => ({ ...row, expires_at: expiresAt.toISOString() }));
}

export async function revokeAccessToken({ db }: Context, userId: string, id: string) {
  await db
    .delete(accessTokens)
    .where(and(eq(accessTokens.id, id), eq(accessTokens.userId, userId)));
}

/** A fresh user for automated tests. It has no password, so nobody can log in as it. */
export function createEvalUser({ db, now }: Context, profile: ProfileInput) {
  return db.transaction(async (tx) => {
    const userId = randomUUID();
    await tx
      .insert(schema.user)
      .values({ id: userId, name: "Evaluation user", email: `${userId}@eval.invalid` });
    await saveProfile(tx, userId, profile);
    return issue(tx, userId, "Evaluation", now(), EVAL_TOKEN_DAYS);
  });
}
