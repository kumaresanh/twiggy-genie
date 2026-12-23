import { placeOrderInput } from "@twiggy/core";
import { readBody, userRoute } from "@/server/http";

export const GET = userRoute(({ commerce, userId }) => commerce.listOrders(userId));

export const POST = userRoute(async ({ commerce, userId, request }) => {
  const { confirmation_id } = await readBody(request, placeOrderInput);
  return commerce.placeOrder(userId, confirmation_id);
});
