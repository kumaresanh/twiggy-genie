import { userRoute } from "@/server/http";
import { orderEvents } from "@/server/order-events";

/** A whole demo delivery takes three and a half minutes. */
export const maxDuration = 300;

export const GET = userRoute<{ orderId: string }>(async ({ commerce, userId, params }) =>
  orderEvents(commerce, userId, await commerce.trackOrder(userId, params.orderId)),
);
