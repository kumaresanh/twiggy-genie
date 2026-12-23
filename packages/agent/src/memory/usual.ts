import type { OrderView } from "@twiggy/core";

export interface Usual {
  order: OrderView;
  times: number;
}

/**
 * The order this user repeats most, leaving out cancelled ones. The newest wins a tie, so someone
 * with a single past order still has a usual.
 */
export function usualOrder(newestFirst: OrderView[]): Usual | null {
  const kept = newestFirst.filter((order) => order.status !== "CANCELLED");
  const repeats = Map.groupBy(kept, ({ items }) =>
    items
      .map((item) => `${item.quantity} ${item.dish_id}`)
      .sort()
      .join(),
  );
  const [most] = [...repeats.values()].sort((a, b) => b.length - a.length);
  const [order] = most ?? [];
  return most && order ? { order, times: most.length } : null;
}
