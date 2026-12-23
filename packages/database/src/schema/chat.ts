import { index, integer, json, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { userReference } from "./auth.ts";

const instant = (name: string) => timestamp(name, { withTimezone: true });

/** The JSON columns belong to @twiggy/agent. `json`, not `jsonb`, keeps its key order. */
export const conversations = pgTable(
  "conversations",
  {
    id: text("id").primaryKey(),
    userId: userReference(),
    /** Null until the first reply is saved. */
    state: json("state"),
    /** While this is in the future a reply is being written, so a second message has to wait. */
    busyUntil: instant("busy_until"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [index("conversations_user_idx").on(table.userId, table.updatedAt)],
);

export const messages = pgTable(
  "messages",
  {
    position: integer("position").primaryKey().generatedAlwaysAsIdentity(),
    conversationId: text("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    message: json("message").notNull(),
  },
  (table) => [index("messages_conversation_idx").on(table.conversationId, table.position)],
);
