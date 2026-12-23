import { randomUUID } from "node:crypto";
import { type GenieReply, NEW_CONVERSATION } from "@twiggy/agent";
import type { GenieMessage } from "@twiggy/agent/messages";
import { afterAll, beforeAll, expect, test } from "vitest";
import { newUser, startTwiggy, type Twiggy } from "../../../tests/contract/harness.ts";
import { latestConversation, openConversation, saveReply } from "../src/server/conversations.ts";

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

test("one reply at a time, saved with its question and its state", async () => {
  const { db } = twiggy;
  const userId = await newUserId();
  const id = randomUUID();
  expect(await openConversation(db, userId, id)).toEqual({ state: NEW_CONVERSATION, history: [] });
  expect(await openConversation(db, userId, id)).toBeNull();

  const reply: GenieReply = {
    message: message("assistant", "Here you go."),
    state: { ...NEW_CONVERSATION, waitingFor: "cnf_1" },
    toolCalls: 1,
  };
  const asked = message("user", "a dosa");
  await saveReply(db, id, asked, reply);
  expect(await openConversation(db, userId, id)).toEqual({
    state: reply.state,
    history: [asked, reply.message],
  });
  expect(await latestConversation(db, userId)).toEqual({ id, messages: [asked, reply.message] });
});

test("nobody can open another user's conversation", async () => {
  const { db } = twiggy;
  const id = randomUUID();
  const owner = await newUserId();
  await openConversation(db, owner, id);
  await saveReply(db, id, message("user", "hi"), {
    message: message("assistant", "hello"),
    state: NEW_CONVERSATION,
    toolCalls: 0,
  });
  const stranger = await newUserId();
  expect(await openConversation(db, stranger, id)).toBeNull();
  expect(await latestConversation(db, stranger)).toEqual({ id: null, messages: [] });
});
