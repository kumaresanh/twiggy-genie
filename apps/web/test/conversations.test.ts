import { randomUUID } from "node:crypto";
import { type GenieReply, NEW_CONVERSATION } from "@twiggy/agent";
import type { GenieMessage } from "@twiggy/agent/messages";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { newUser, startTwiggy, type Twiggy } from "../../../tests/contract/harness.ts";
import {
  latestConversation,
  limitsOfChat,
  openConversation,
  saveReply,
} from "../src/server/conversations.ts";

let twiggy: Twiggy;
beforeAll(async () => {
  twiggy = await startTwiggy();
}, 60_000);
afterAll(() => twiggy.close());

async function newUserId() {
  const { token } = await newUser(twiggy.commerce);
  return (await twiggy.commerce.resolveAccessToken(token))?.userId ?? "";
}
const message = (role: "user" | "assistant", text: string): GenieMessage => ({
  id: randomUUID(),
  role,
  parts: [{ type: "text", text }],
});

const replyOf = (text: string, state = NEW_CONVERSATION): GenieReply => ({
  message: message("assistant", text),
  state,
});

/** Opens a conversation that must be free, and returns what is needed to save the reply. */
async function open(userId: string, id: string, lastSeenReply: string | null = null) {
  const opened = await openConversation(twiggy.db, userId, id, lastSeenReply);
  if (opened.status !== "open") throw new Error(`The conversation is ${opened.status}.`);
  return { id, ...opened };
}

test("a chat that was saved before group orders still opens", async () => {
  const { db } = twiggy;
  const userId = await newUserId();
  const { id, lease } = await open(userId, randomUUID());
  const step = { toolCallId: "1", state: "output-available", input: {} };
  const old = {
    ...message("assistant", "Order placed."),
    parts: [
      { ...step, type: "tool-preview_order", output: { items: [], total: 0 } },
      { ...step, type: "tool-place_order", output: { outcome: "placed", order: { items: [] } } },
    ],
  } as unknown as GenieMessage;
  const reply = { message: old, state: NEW_CONVERSATION };
  await saveReply(db, { id, lease }, message("user", "yes"), reply);
  const { messages } = await latestConversation(db, userId);
  expect(messages.at(-1)?.parts).toMatchObject([
    { output: { friends: [], group: null } },
    { output: { order: { split: [] } } },
  ]);
});

test("one reply at a time, saved with its question and its state", async () => {
  const { db } = twiggy;
  const userId = await newUserId();
  const id = randomUUID();
  const first = await open(userId, id);
  expect(first).toMatchObject({ state: NEW_CONVERSATION, history: [] });
  expect(await openConversation(db, userId, id, null)).toEqual({ status: "busy" });

  const reply = replyOf("Here you go.", {
    ...NEW_CONVERSATION,
    open: { about: "preview", confirmation_id: "cnf_1" },
  });
  const asked = message("user", "a dosa");
  await saveReply(db, first, asked, reply);
  expect(await latestConversation(db, userId)).toEqual({ id, messages: [asked, reply.message] });
  expect(await open(userId, id, reply.message.id)).toMatchObject({
    state: reply.state,
    history: [asked, reply.message],
  });
});

test("an answer to an older reply is refused, so it cannot approve a newer preview", async () => {
  const { db } = twiggy;
  const userId = await newUserId();
  const id = randomUUID();
  const older = replyOf("One dosa, ₹343.");
  await saveReply(db, await open(userId, id), message("user", "a dosa"), older);
  const newer = replyOf("Two dosas, ₹686.");
  const second = await open(userId, id, older.message.id);
  await saveReply(db, second, message("user", "make it two"), newer);

  expect(await openConversation(db, userId, id, older.message.id)).toEqual({ status: "moved" });
  expect(await openConversation(db, userId, id, null)).toEqual({ status: "moved" });
  // Nor does a refused message in a chat that does not exist hide the real one.
  expect(await openConversation(db, userId, randomUUID(), "zzz")).toEqual({ status: "moved" });
  expect((await latestConversation(db, userId)).id).toBe(id);
  // Refusing does not keep the conversation busy.
  expect((await open(userId, id, newer.message.id)).history).toHaveLength(4);
});

test("a reply that took too long cannot overwrite the one that replaced it", async () => {
  const { db } = twiggy;
  const userId = await newUserId();
  const id = randomUUID();
  const slow = await open(userId, id);
  vi.useFakeTimers({ now: Date.now() + 71_000, toFake: ["Date"] });
  const next = await open(userId, id);
  vi.useRealTimers();
  await saveReply(db, slow, message("user", "slow"), replyOf("Too late."));
  expect(await latestConversation(db, userId)).toEqual({ id: null, messages: [] });
  await saveReply(db, next, message("user", "next"), replyOf("In time."));
  expect((await latestConversation(db, userId)).messages).toHaveLength(2);
});

test("nobody can open another user's conversation, or read its limits", async () => {
  const { db } = twiggy;
  const id = randomUUID();
  const owner = await newUserId();
  const avoid = { diet: "jain" as const, allergens: ["peanut"] };
  const state = { ...NEW_CONVERSATION, avoid };
  await saveReply(db, await open(owner, id), message("user", "hi"), replyOf("hello", state));
  expect(await limitsOfChat(db, owner, id)).toEqual({
    diet: "jain",
    exclude_allergens: ["peanut"],
  });
  const stranger = await newUserId();
  expect(await openConversation(db, stranger, id, null)).toEqual({ status: "busy" });
  expect(await latestConversation(db, stranger)).toEqual({ id: null, messages: [] });
  expect(await limitsOfChat(db, stranger, id)).toEqual({ exclude_allergens: [] });
});
