import { randomBytes } from "node:crypto";
import { DomainError, type GroupView, type JoinGroupInput, type ShareView } from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { count, eq } from "drizzle-orm";
import type { Context } from "../context.ts";
import { hostName, loadProfile } from "../profiles/customer.ts";
import {
  type Cart,
  clearCarts,
  costOf,
  lockCart,
  markCartChanged,
  presentLines,
  readCart,
  totalOf,
} from "./cart-store.ts";
import { loadOrder } from "./orders.ts";

/**
 * A group order is one cart, the host's, that the carts of friends have joined. Each friend orders
 * as themselves, so their own diet and allergies are checked. Only the host can place the order.
 */

const { carts, orders, orderShares, user } = schema;
const MOST_FRIENDS = 20;

const notFound = () =>
  new DomainError("GROUP_NOT_FOUND", "This group order has ended, or the link is not complete.");

export function shareCart({ db, site }: Context, userId: string): Promise<ShareView> {
  return db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    if (cart.hostId) {
      throw new DomainError("GROUP_ORDER", "You are in a friend’s group order already.");
    }
    if (!cart.restaurant) {
      throw new DomainError(
        "CART_EMPTY",
        "Add your own dish first. It decides which restaurant the group orders from.",
      );
    }
    const group_id = cart.shareId ?? randomBytes(16).toString("base64url");
    await tx.update(carts).set({ shareId: group_id }).where(eq(carts.id, cart.id));
    return {
      group_id,
      link: `${site}/group/${group_id}`,
      next_step: `Friends open the link and add dishes from ${cart.restaurant.name}. Preview the order when everybody is done.`,
    };
  });
}

const hostOf = (db: Database, groupId: string) =>
  db
    .select({ id: carts.id, userId: carts.userId, name: user.name })
    .from(carts)
    .innerJoin(user, eq(user.id, carts.userId))
    .where(eq(carts.shareId, groupId));

export function joinGroup(
  { db }: Context,
  userId: string,
  groupId: string,
  { name, replace_cart }: JoinGroupInput,
): Promise<void> {
  return db.transaction(async (tx) => {
    // The host's cart is locked first, here and in every change by a friend.
    const [host] = await hostOf(tx, groupId).for("update", { of: carts });
    if (!host) throw notFound();
    if (host.userId === userId) return;
    await loadProfile(tx, userId);
    const cart = await lockCart(tx, userId);
    if (cart.hostId !== host.id) {
      const [friends] = await tx
        .select({ count: count() })
        .from(carts)
        .where(eq(carts.hostCartId, host.id));
      if ((friends?.count ?? 0) >= MOST_FRIENDS) {
        throw new DomainError("GROUP_ORDER", `This group is full with ${MOST_FRIENDS} friends.`);
      }
      if (cart.restaurant && !replace_cart) {
        throw new DomainError(
          "CART_RESTAURANT_CONFLICT",
          `Joining empties your current cart from ${cart.restaurant.name}.`,
        );
      }
      await leave(tx, cart);
      await clearCarts(tx, eq(carts.id, cart.id));
    }
    await tx
      .update(carts)
      .set({ hostCartId: host.id, nickname: name })
      .where(eq(carts.id, cart.id));
  });
}

/** A host who stops the group keeps the own dishes. A friend who leaves takes theirs along. */
async function leave(tx: Database, cart: Cart): Promise<void> {
  if (cart.shareId) {
    await clearCarts(tx, eq(carts.hostCartId, cart.id));
    await tx.update(carts).set({ shareId: null }).where(eq(carts.id, cart.id));
    await markCartChanged(tx, cart, cart.restaurant?.id ?? null);
  } else if (cart.hostId) {
    await markCartChanged(tx, cart, null);
    await clearCarts(tx, eq(carts.id, cart.id));
  }
}

export function leaveGroup({ db }: Context, userId: string): Promise<void> {
  return db.transaction(async (tx) => leave(tx, await lockCart(tx, userId)));
}

export async function viewGroup(
  { db, now }: Context,
  userId: string,
  groupId: string,
): Promise<GroupView> {
  const [host] = await hostOf(db, groupId);
  if (!host) return orderedGroup(db, userId, groupId, now());
  const cart = await readCart(db, host.userId);
  const friends = await db
    .select({ userId: carts.userId, name: carts.nickname })
    .from(carts)
    .where(eq(carts.hostCartId, host.id));
  const isFriend = friends.some((friend) => friend.userId === userId);
  const role = host.userId === userId ? "host" : isFriend ? "friend" : "visitor";
  const { restaurant } = cart;
  const linesOf = (id: string) =>
    id === host.userId ? cart.lines : (cart.friends.find((one) => one.userId === id)?.lines ?? []);
  return {
    host: hostName(host.name),
    role,
    restaurant: restaurant && { restaurant_id: restaurant.id, name: restaurant.name },
    people:
      role === "visitor"
        ? []
        : [{ ...host, name: hostName(host.name) }, ...friends].map((person) => ({
            name: person.name ?? "",
            is_you: person.userId === userId,
            items: presentLines(linesOf(person.userId)),
            total: costOf(linesOf(person.userId)),
          })),
    total: role === "visitor" ? 0 : totalOf(cart),
    order: null,
  };
}

/** After the yes. Only those who ordered along can still see it. */
async function orderedGroup(
  db: Database,
  userId: string,
  groupId: string,
  now: Date,
): Promise<GroupView> {
  const [found] = await db
    .select({ id: orders.id, hostId: orders.userId, name: user.name })
    .from(orders)
    .innerJoin(user, eq(user.id, orders.userId))
    .where(eq(orders.shareId, groupId));
  if (!found) throw notFound();
  const order = await loadOrder(db, found.hostId, found.id, now);
  const shares = await db.select().from(orderShares).where(eq(orderShares.orderId, found.id));
  const isHost = found.hostId === userId;
  if (!isHost && !shares.some((share) => share.userId === userId)) throw notFound();
  const { restaurant, total, status, minutes_left } = order;
  return {
    host: hostName(found.name),
    role: isHost ? "host" : "friend",
    restaurant,
    people: shares.map(({ name, total, ...share }) => ({
      name,
      total,
      items: [],
      is_you: share.userId === userId,
    })),
    total,
    order: { status, minutes_left },
  };
}
