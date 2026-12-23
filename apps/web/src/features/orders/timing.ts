import type { OrderStatus, OrderView } from "@twiggy/core";
export const stage: Record<OrderStatus, string> = {
  PLACED: "Placed",
  ACCEPTED: "Accepted",
  PREPARING: "Cooking",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
export function nextDelay(order: Pick<OrderView, "timeline" | "status">, now: number) {
  if (order.status === "CANCELLED" || order.status === "DELIVERED") return null;
  const next = order.timeline.find((entry) => !entry.reached);
  return next ? Math.max(0, Date.parse(next.at) - now) : null;
}
export function date(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}
