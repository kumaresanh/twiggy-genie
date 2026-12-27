import type { GenieMessage } from "@twiggy/agent/messages";
import { consumeStream, createUIMessageStreamResponse } from "ai";
import { after } from "next/server";
import { z } from "zod";
import { latestConversation, openConversation, saveReply } from "@/server/conversations";
import { problem, readBody, userRoute } from "@/server/http";
import { addressOf, withinLimit } from "@/server/rate-limit";
import { replyLine } from "@/server/reply-log";
import { services } from "@/server/services";
import { weatherIn } from "@/server/weather";

export const maxDuration = 60;

const chatInput = z.strictObject({
  id: z.uuid(),
  text: z.string().trim().min(1).max(500),
  /** Id of Genie's latest reply on the screen, or null in an empty chat. */
  after: z.string().max(100).nullable(),
});

const PER_USER = { limit: 15, windowMs: 60_000 };
/**
 * Messages in a day that may use a model. About 1 in 16 needs one. The limits protect the AI budget
 * if someone scripts many accounts. Above them code answers alone, so nobody can switch Genie off
 * for others.
 */
const DAY_MS = 24 * 60 * 60 * 1_000;
const AI_PER_ADDRESS = { limit: 1_500, windowMs: DAY_MS };
const AI_FOR_EVERYONE = { limit: 6_000, windowMs: DAY_MS };

// Genie can place and cancel orders through its signed-in connection.
const chat = { requiresOrdering: true };
export const GET = userRoute(
  async ({ userId }) => latestConversation((await services()).db, userId),
  chat,
);

export const POST = userRoute(async ({ request, userId, access, commerce }) => {
  const { id, text, after: lastSeenReply } = await readBody(request, chatInput);
  const { db, genie, genieWithoutAi, mcp } = await services();
  const { city, diet, allergens, budget } = await commerce.getProfile(userId);
  if (!(await withinLimit(db, `chat:${userId}`, PER_USER))) {
    return problem(429, "RATE_LIMITED", "That is a lot of messages. Wait a minute and try again.");
  }
  const conversation = await openConversation(db, userId, id, lastSeenReply);
  if (conversation.status === "busy") {
    return problem(409, "CHAT_BUSY", "Genie is still answering your last message.");
  }
  if (conversation.status === "moved") {
    return problem(409, "CHAT_MOVED", "This chat has newer messages. Read them, then send again.");
  }
  const { lease, state, history } = conversation;

  const weather = await weatherIn(city);
  const mayUseAi =
    (await withinLimit(db, `ai:${addressOf(request)}`, AI_PER_ADDRESS)) &&
    (await withinLimit(db, "ai", AI_FOR_EVERYONE));

  const asked: GenieMessage = {
    id: crypto.randomUUID(),
    role: "user",
    parts: [{ type: "text", text }],
  };
  const saved = Promise.withResolvers<void>();
  const response = createUIMessageStreamResponse({
    stream: (mayUseAi ? genie : genieWithoutAi)({
      state,
      history,
      text,
      customer: { city, diet, allergens, budget },
      weather,
      fetch: mcp.fetchAs(userId, access),
      onReply: (reply) => {
        console.info(replyLine(reply.message));
        const save = () => saveReply(db, { id, lease }, asked, reply);
        // An order may just have been placed, so one failed write is worth a second try.
        return save().catch(save).finally(saved.resolve);
      },
    }),
    consumeSseStream: consumeStream,
  });
  // Keeps the server working until the reply is saved, even if the browser goes away.
  after(() => saved.promise);
  return response;
}, chat);
