import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { ProfileInput } from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { and, desc, eq, gt } from "drizzle-orm";
import type { Context } from "../context.ts";
import { saveProfile } from "../profiles/service.ts";

const DAY_MS = 24 * 60 * 60 * 1_000;
const USER_TOKEN_DAYS = 30;
const EVAL_TOKEN_DAYS = 1;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

async function issue(
  db: Database,
  userId: string,
  name: string,
  now: Date,
  days: number,
  canOrder = true,
) {
  const token = `twg_${randomBytes(32).toString("base64url")}`;
  const expiresAt = new Date(now.getTime() + days * DAY_MS);
  const id = randomUUID();
  await db
    .insert(schema.accessTokens)
    .values({ id, userId, name, tokenHash: hash(token), expiresAt, canOrder });
  return { id, name, token, expires_at: expiresAt.toISOString(), can_order: canOrder };
}

/** The token itself is returned once here and never stored. */
export function issueAccessToken(
  { db, now }: Context,
  userId: string,
  name: string,
  canOrder?: boolean,
) {
  return issue(db, userId, name, now(), USER_TOKEN_DAYS, canOrder);
}

export async function resolveAccessToken({ db, now }: Context, token: string) {
  const { accessTokens } = schema;
  const [found] = await db
    .select({
      userId: accessTokens.userId,
      expiresAt: accessTokens.expiresAt,
      canOrder: accessTokens.canOrder,
    })
    .from(accessTokens)
    .where(and(eq(accessTokens.tokenHash, hash(token)), gt(accessTokens.expiresAt, now())));
  return found ?? null;
}

export async function listAccessTokens({ db }: Context, userId: string) {
  const { accessTokens } = schema;
  const rows = await db
    .select({
      id: accessTokens.id,
      name: accessTokens.name,
      expiresAt: accessTokens.expiresAt,
      can_order: accessTokens.canOrder,
    })
    .from(accessTokens)
    .where(eq(accessTokens.userId, userId))
    .orderBy(desc(accessTokens.createdAt));
  return rows.map(({ expiresAt, ...row }) => ({ ...row, expires_at: expiresAt.toISOString() }));
}

export async function revokeAccessToken({ db }: Context, userId: string, id: string) {
  const { accessTokens } = schema;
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
