import { addToCartInput } from "@twiggy/core";
import { readBody, userRoute } from "@/server/http";

export const POST = userRoute(async ({ commerce, userId, request }) =>
  commerce.addToCart(userId, await readBody(request, addToCartInput)),
);
