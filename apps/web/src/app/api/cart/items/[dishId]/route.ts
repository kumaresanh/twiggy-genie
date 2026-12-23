import { updateCartItemInput } from "@twiggy/core";
import { readBody, userRoute } from "@/server/http";

const body = updateCartItemInput.pick({ quantity: true });

export const PATCH = userRoute<{ dishId: string }>(async ({ commerce, userId, request, params }) =>
  commerce.updateCartItem(userId, {
    dish_id: params.dishId,
    ...(await readBody(request, body)),
  }),
);
