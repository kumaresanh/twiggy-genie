import { type ConversationState, type GenieReply, NEW_CONVERSATION } from "@twiggy/agent";
import type { GenieMessage } from "@twiggy/agent/messages";
import type { TighterRestrictions } from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";

const { conversations, messages } = schema;

/** Longer than the chat route may run, so only a crashed reply is ever overtaken. */
const BUSY_MS = 70_000;
/** What the chat page shows after a reload. */
const SHOWN_MESSAGES = 60;

/** Chats from before group orders were saved without these fields, and still have to open. */
function upToDate(message: GenieMessage): GenieMessage {
  const parts = message.parts.map((part) => {
    if (!("output" in part) || !part.output) return part;
    const output: { order?: object | null } = part.output;
    const order = output.order && { split: [], ...output.order };
    const later = { friends: [], group: null, split: [] };
    return { ...part, output: { ...later, ...output, ...(order && { order }) } };
  });
  return { ...message, parts: parts as GenieMessage["parts"] };
}

async function lastMessages(db: Database, conversationId: string): Promise<GenieMessage[]> {
  const rows = await db
    .select({ message: messages.message })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.position))
    .limit(SHOWN_MESSAGES);
  return rows.reverse().map(({ message }) => upToDate(message as GenieMessage));
}

export async function latestConversation(db: Database, userId: string) {
  const [latest] = await db
    .select({ id: conversations.id })
    .from(conversations)
    // A chat without a saved reply is empty, for example after a message that was refused.
    .where(and(eq(conversations.userId, userId), isNotNull(conversations.state)))
    .orderBy(desc(conversations.updatedAt))
    .limit(1);
  return {
    id: latest?.id ?? null,
    messages: latest ? await lastMessages(db, latest.id) : [],
  };
}

/** What the user told Genie to avoid, for dishes added with a button in that chat. */
export async function limitsOfChat(
  db: Database,
  userId: string,
  id: string | undefined,
): Promise<TighterRestrictions> {
  if (!id) return {};
  const [chat] = await db
    .select({ state: conversations.state })
    .from(conversations)
    .where(and(eq(conversations.id, id), eq(conversations.userId, userId)));
  const { avoid } = (chat?.state as ConversationState | null | undefined) ?? NEW_CONVERSATION;
  return { ...(avoid.diet && { diet: avoid.diet }), exclude_allergens: avoid.allergens };
}

/**
 * Takes the conversation for one reply, creating it if it is new.
 *
 * - `busy`: another reply is still being written, or the id belongs to someone else. The two look
 *   the same on purpose.
 * - `moved`: the user has not seen the latest reply, so a "yes" would be about something else.
 */
export async function openConversation(
  db: Database,
  userId: string,
  id: string,
  lastSeenReply: string | null,
) {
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
  if (!taken) return { status: "busy" } as const;

  const history = await lastMessages(db, id);
  const latestReply = history.findLast(({ role }) => role === "assistant")?.id ?? null;
  if (latestReply !== lastSeenReply) {
    await db.update(conversations).set({ busyUntil: null }).where(heldBy(id, busyUntil));
    return { status: "moved" } as const;
  }
  return {
    status: "open",
    /** Proves on saving that nobody took the conversation over in the meantime. */
    lease: busyUntil,
    state: (taken.state as ConversationState | null) ?? NEW_CONVERSATION,
    history,
  } as const;
}

const heldBy = (id: string, lease: Date) =>
  and(eq(conversations.id, id), eq(conversations.busyUntil, lease));

/** Saves nothing when a newer reply has taken the conversation over. */
export async function saveReply(
  db: Database,
  { id, lease }: { id: string; lease: Date },
  asked: GenieMessage,
  { message, state }: GenieReply,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [held] = await tx
      .update(conversations)
      .set({ state, busyUntil: null, updatedAt: new Date() })
      .where(heldBy(id, lease))
      .returning({ id: conversations.id });
    if (!held) return;
    // One statement each, because the order of rows in a single insert is not promised.
    await tx.insert(messages).values({ conversationId: id, message: asked });
    await tx.insert(messages).values({ conversationId: id, message });
  });
}
