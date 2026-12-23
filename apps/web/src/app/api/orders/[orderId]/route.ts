import { userRoute } from "@/server/http";

export const GET = userRoute<{ orderId: string }>(({ commerce, userId, params }) =>
  commerce.trackOrder(userId, params.orderId),
);
