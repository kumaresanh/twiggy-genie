import { userRoute } from "@/server/http";

export const POST = userRoute<{ orderId: string }>(({ commerce, userId, params }) =>
  commerce.cancelOrder(userId, params.orderId),
);
