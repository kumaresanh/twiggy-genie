import type { GenieMessage } from "@twiggy/agent/messages";
import { consumeStream, createUIMessageStreamResponse } from "ai";
import { after } from "next/server";
import { z } from "zod";
import { latestConversation, openConversation, saveReply } from "@/server/conversations";
import { problem, readBody, userRoute } from "@/server/http";
import { withinLimit } from "@/server/rate-limit";
import { services } from "@/server/services";

export const maxDuration = 60;

const chatInput = z.strictObject({
  id: z.uuid(),
  text: z.string().trim().min(1).max(500),
});

const PER_USER = { limit: 15, windowMs: 60_000 };
/** Protects the AI budget if someone scripts many accounts. */
const EVERYONE = { limit: 2_000, windowMs: 24 * 60 * 60 * 1_000 };

export const GET = userRoute(async ({ userId }) =>
  latestConversation((await services()).db, userId),
);

export const POST = userRoute(async ({ request, userId, commerce }) => {
  const { id, text } = await readBody(request, chatInput);
  const { db, genie, mcp } = await services();
  const { city, diet, allergens, budget } = await commerce.getProfile(userId);
  const allowed =
    (await withinLimit(db, `chat:${userId}`, PER_USER)) &&
    (await withinLimit(db, "chat", EVERYONE));
  if (!allowed) {
    return problem(429, "RATE_LIMITED", "That is a lot of messages. Wait a minute and try again.");
  }
  const conversation = await openConversation(db, userId, id);
  if (!conversation) {
    return problem(409, "CHAT_BUSY", "Genie is still answering your last message.");
  }

  const asked: GenieMessage = {
    id: crypto.randomUUID(),
    role: "user",
    parts: [{ type: "text", text }],
  };
  const saved = Promise.withResolvers<void>();
  const response = createUIMessageStreamResponse({
    stream: genie({
      ...conversation,
      text,
      customer: { city, diet, allergens, budget },
      fetch: mcp.fetchAs(userId),
      onReply: (reply) => saveReply(db, id, asked, reply).finally(saved.resolve),
    }),
    consumeSseStream: consumeStream,
  });
  // Keeps the server working until the reply is saved, even if the browser goes away.
  after(() => saved.promise);
  return response;
});
