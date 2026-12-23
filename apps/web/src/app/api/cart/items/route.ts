import { addToCartInput } from "@twiggy/core";
import { z } from "zod";
import { limitsOfChat } from "@/server/conversations";
import { readBody, userRoute } from "@/server/http";
import { services } from "@/server/services";

/** `chat_id` is sent by buttons inside a chat, so its limits hold there too. */
const input = addToCartInput.extend({ chat_id: z.uuid().optional() });

export const POST = userRoute(async ({ commerce, userId, request }) => {
  const { chat_id, ...dish } = await readBody(request, input);
  const { db } = await services();
  return commerce.addToCart(userId, { ...dish, ...(await limitsOfChat(db, userId, chat_id)) });
});
