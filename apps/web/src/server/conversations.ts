import { type ConversationState, type GenieReply, NEW_CONVERSATION } from "@twiggy/agent";
import type { GenieMessage } from "@twiggy/agent/messages";
import { type Database, schema } from "@twiggy/database";
import { desc, eq, sql } from "drizzle-orm";

const { conversations, messages } = schema;

/** Longer than any reply can take, so a crashed one does not block the chat for long. */
const BUSY_MS = 70_000;
/** What the chat page shows after a reload. */
const SHOWN_MESSAGES = 60;

async function lastMessages(db: Database, conversationId: string): Promise<GenieMessage[]> {
  const rows = await db
    .select({ message: messages.message })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.position))
    .limit(SHOWN_MESSAGES);
  return rows.reverse().map(({ message }) => message as GenieMessage);
}

export async function latestConversation(db: Database, userId: string) {
  const [latest] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.userId, userId))
    .orderBy(desc(conversations.updatedAt))
    .limit(1);
  return {
    id: latest?.id ?? null,
    messages: latest ? await lastMessages(db, latest.id) : [],
  };
}

/**
 * Takes the conversation for one reply, creating it if it is new. Returns null when another reply
 * is still being written, or when the id belongs to someone else: the two look the same on purpose.
 */
export async function openConversation(db: Database, userId: string, id: string) {
  const now = new Date();
  const busyUntil = new Date(now.getTime() + BUSY_MS);
  const { userId: owner, busyUntil: busy } = conversations;
  const [taken] = await db
    .insert(conversations)
    .values({ id, userId, busyUntil, updatedAt: now })
    .onConflictDoUpdate({
      target: conversations.id,
      set: { busyUntil, updatedAt: now },
      setWhere: sql`${owner} = ${userId} and (${busy} is null or ${busy} < ${now.toISOString()}::timestamptz)`,
    })
    .returning({ state: conversations.state });
  if (!taken) return null;
  return {
    state: (taken.state as ConversationState | null) ?? NEW_CONVERSATION,
    history: await lastMessages(db, id),
  };
}

export async function saveReply(
  db: Database,
  id: string,
  asked: GenieMessage,
  { message, state }: GenieReply,
): Promise<void> {
  await db.transaction(async (tx) => {
    // One statement each, because the order of rows in a single insert is not promised.
    await tx.insert(messages).values({ conversationId: id, message: asked });
    await tx.insert(messages).values({ conversationId: id, message });
    await tx
      .update(conversations)
      .set({ state, busyUntil: null, updatedAt: new Date() })
      .where(eq(conversations.id, id));
  });
}
