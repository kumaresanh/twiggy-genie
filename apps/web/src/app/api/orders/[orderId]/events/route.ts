import { problem, userRoute } from "@/server/http";
import { orderEvents } from "@/server/order-events";
import { withinLimit } from "@/server/rate-limit";
import { services } from "@/server/services";

/** A whole demo delivery takes three and a half minutes. */
export const maxDuration = 300;

/** Room for several tabs that reconnect, but not for hundreds of open streams. */
const STREAMS = { limit: 40, windowMs: 60_000 };

export const GET = userRoute<{ orderId: string }>(async ({ commerce, userId, params }) => {
  const { db } = await services();
  if (!(await withinLimit(db, `streams:${userId}`, STREAMS))) {
    return problem(429, "RATE_LIMITED", "Too many open order pages. Wait a minute.");
  }
  return orderEvents(commerce, userId, await commerce.trackOrder(userId, params.orderId));
});
