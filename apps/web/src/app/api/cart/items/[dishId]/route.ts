import { updateCartItemInput } from "@twiggy/core";
import { z } from "zod";
import { limitsOfChat } from "@/server/conversations";
import { readBody, userRoute } from "@/server/http";
import { services } from "@/server/services";

const input = updateCartItemInput.pick({ quantity: true }).extend({ chat_id: z.uuid().optional() });

export const PATCH = userRoute<{ dishId: string }>(
  async ({ commerce, userId, request, params }) => {
    const { chat_id, quantity } = await readBody(request, input);
    const { db } = await services();
    const limits = await limitsOfChat(db, userId, chat_id);
    const dish_id = updateCartItemInput.shape.dish_id.parse(params.dishId);
    return commerce.updateCartItem(userId, { dish_id, quantity, ...limits });
  },
);
