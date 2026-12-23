import type { OrderStatus, OrderView } from "@twiggy/core";
export const stage: Record<OrderStatus, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Cooking",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export function finished(status: OrderStatus) {
  return status === "CANCELLED" || status === "DELIVERED";
}

export function followOrder(
  id: string,
  receive: (order: OrderView, changed: boolean) => void,
  disconnected: (closed: boolean) => void,
) {
  const source = new EventSource(`/api/orders/${id}/events`);
  let previous: OrderStatus | undefined;

  function close() {
    if (!source.onmessage) return;
    source.onmessage = null;
    source.onerror = null;
    source.close();
  }

  source.onerror = () => disconnected(source.readyState === EventSource.CLOSED);
  source.onmessage = ({ data }) => {
    const order: OrderView = JSON.parse(data);
    // The first event catches up an old card. Reconnects may repeat the last stage.
    const changed = previous !== undefined && previous !== order.status;
    previous = order.status;
    if (finished(order.status)) close();
    receive(order, changed);
  };
  return close;
}

export function date(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}
