import type { Commerce } from "@twiggy/commerce";
import type { OrderView } from "@twiggy/core";

/** Also looks between stages, because the order can be cancelled from another screen. */
const LONGEST_WAIT_MS = 15_000;

function msToNextLook({ timeline }: OrderView): number {
  const next = timeline.find(({ reached }) => !reached);
  const wait = next ? Date.parse(next.at) - Date.now() + 50 : LONGEST_WAIT_MS;
  return Math.min(Math.max(wait, 250), LONGEST_WAIT_MS);
}

/** Server-sent events: the order now, then again at every change, until it is over. */
export function orderEvents(
  { trackOrder }: Pick<Commerce, "trackOrder">,
  userId: string,
  first: OrderView,
): Response {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hasLeft = false;
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (order: OrderView) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(order)}\n\n`));
      const follow = (order: OrderView) => {
        if (order.status === "DELIVERED" || order.status === "CANCELLED") {
          controller.close();
          return;
        }
        timer = setTimeout(async () => {
          try {
            const now = await trackOrder(userId, order.order_id);
            if (hasLeft) return;
            if (now.status !== order.status) send(now);
            follow(now);
          } catch (error) {
            // The browser reconnects by itself when the stream breaks.
            if (!hasLeft) controller.error(error);
          }
        }, msToNextLook(order));
      };
      send(first);
      follow(first);
    },
    cancel() {
      hasLeft = true;
      clearTimeout(timer);
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
}
