import {
  assertCancellable,
  DomainError,
  minutesLeft,
  type OrderTerms,
  type OrderView,
  orderStatus,
  orderTimeline,
  REPEAT_WINDOW_MINUTES,
  reconfirmReasons,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { and, asc, desc, eq, gt, inArray, isNull, type SQL } from "drizzle-orm";
import type { Context } from "../context.ts";
import { allLines, type Cart, presentLine } from "./cart-store.ts";

const { orderItems, orderShares, orders, restaurants } = schema;
const HISTORY_LENGTH = 20;

/** Compare each recent order separately while checkout holds the cart lock. */
export async function reasonsFor(
  db: Database,
  cart: Cart & { restaurant: NonNullable<Cart["restaurant"]> },
  terms: OrderTerms,
  budget: number | null,
  now: Date,
) {
  const since = new Date(now.getTime() - REPEAT_WINDOW_MINUTES * 60_000);
  const rows = await db
    .select({ orderId: orders.id, dishId: orderItems.dishId, quantity: orderItems.quantity })
    .from(orders)
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .where(
      and(
        eq(orders.userId, terms.userId),
        eq(orders.restaurantId, cart.restaurant.id),
        gt(orders.placedAt, since),
        isNull(orders.cancelledAt),
      ),
    );
  const wanted = new Map(allLines(cart).map(({ dish, quantity }) => [dish.id, quantity]));
  const recent = Map.groupBy(rows, (row) => row.orderId);
  const repeated = recent
    .values()
    .some(
      (items) =>
        items.length === wanted.size &&
        items.every(({ dishId, quantity }) => wanted.get(dishId) === quantity),
    );
  return reconfirmReasons(terms.total, budget, repeated);
}

async function selectOrders(db: Database, where: SQL | undefined, now: Date): Promise<OrderView[]> {
  const rows = await db
    .select({ order: orders, restaurant: restaurants.name })
    .from(orders)
    .innerJoin(restaurants, eq(restaurants.id, orders.restaurantId))
    .where(where)
    .orderBy(desc(orders.placedAt))
    .limit(HISTORY_LENGTH);
  if (rows.length === 0) return [];
  const ids = rows.map(({ order }) => order.id);
  const items = Map.groupBy(
    await db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, ids))
      .orderBy(asc(orderItems.dishId)),
    (item) => item.orderId,
  );
  const shares = Map.groupBy(
    await db.select().from(orderShares).where(inArray(orderShares.orderId, ids)),
    (share) => share.orderId,
  );
  return rows.map(({ order, restaurant }) => ({
    order_id: order.id,
    status: orderStatus(order, now),
    restaurant: { restaurant_id: order.restaurantId, name: restaurant },
    items: (items.get(order.id) ?? []).map((item) =>
      presentLine(item.dishId, item.name, item.price, item.quantity),
    ),
    total: order.total,
    split: (shares.get(order.id) ?? []).map(({ name, total }) => ({ name, total })),
    address: order.address,
    eta_minutes: order.etaMinutes,
    approval: order.approvedVia && {
      via: order.approvedVia,
      assistant: order.assistant,
      asked_twice_because: order.askedTwiceBecause ?? [],
    },
    minutes_left: minutesLeft(order, order.etaMinutes, now),
    placed_at: order.placedAt.toISOString(),
    timeline: orderTimeline(order, now).map((entry) => ({ ...entry, at: entry.at.toISOString() })),
  }));
}

/** Another user's order looks exactly like one that does not exist. */
export async function loadOrder(db: Database, userId: string, orderId: string, now: Date) {
  const mine = and(eq(orders.id, orderId), eq(orders.userId, userId));
  const [order] = await selectOrders(db, mine, now);
  if (!order) throw new DomainError("ORDER_NOT_FOUND", `There is no order ${orderId}.`);
  return order;
}

export function trackOrder({ db, now }: Context, userId: string, orderId: string) {
  return loadOrder(db, userId, orderId, now());
}

export async function listOrders({ db, now }: Context, userId: string) {
  return { orders: await selectOrders(db, eq(orders.userId, userId), now()) };
}

export function cancelOrder({ db, now }: Context, userId: string, orderId: string) {
  return db.transaction(async (tx) => {
    const time = now();
    const [times] = await tx
      .select({ placedAt: orders.placedAt, cancelledAt: orders.cancelledAt })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId)))
      .for("update");
    if (times && !times.cancelledAt) {
      assertCancellable(times, time);
      await tx.update(orders).set({ cancelledAt: time }).where(eq(orders.id, orderId));
    }
    return loadOrder(tx, userId, orderId, time);
  });
}
