import { randomUUID } from "node:crypto";
import {
  type CartView,
  cartTotal,
  type Dish,
  DomainError,
  deliveryEtaMinutes,
  type Restaurant,
  travelMinutes,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { asc, eq, inArray, or, type SQL, sql } from "drizzle-orm";
import { type Customer, restrictionsFor, verificationNotes } from "../profiles/customer.ts";

const { carts, cartItems, dishes, profiles, restaurants } = schema;

export interface CartLine {
  dish: Dish;
  quantity: number;
}

/** A friend in the host's group order, with the dishes they added and what they must not eat. */
interface Friend extends Pick<Customer, "userId" | "diet" | "allergens"> {
  name: string;
  lines: CartLine[];
}

export interface Cart {
  id: string;
  version: number;
  restaurant: Restaurant | null;
  /** The user's own dishes. */
  lines: CartLine[];
  /** Only in the cart of a host, and only friends who added something. */
  friends: Friend[];
  /** Set in the cart of a host. */
  shareId: string | null;
  /** Set in the cart of a friend. */
  hostId: string | null;
}

/**
 * Locks the user's cart until the transaction ends, so two requests cannot edit or order it at once.
 * A friend locks the host's cart too, and first, so all changes of a group wait for each other.
 */
export async function lockCart(tx: Database, userId: string): Promise<Cart> {
  await tx.insert(carts).values({ id: randomUUID(), userId }).onConflictDoNothing();
  const mine = eq(carts.userId, userId);
  const [own] = await tx.select({ hostId: carts.hostCartId }).from(carts).where(mine);
  const lock = (which: SQL) => tx.select({ id: carts.id }).from(carts).where(which).for("update");
  if (own?.hostId) await lock(eq(carts.id, own.hostId));
  await lock(mine);
  return readCart(tx, userId);
}

export async function readCart(db: Database, userId: string): Promise<Cart> {
  const [found] = await db
    .select({ cart: carts, restaurant: restaurants })
    .from(carts)
    .leftJoin(restaurants, eq(restaurants.id, carts.restaurantId))
    .where(eq(carts.userId, userId));
  if (!found) {
    const nobody = { friends: [], shareId: null, hostId: null };
    return { id: "", version: 0, restaurant: null, lines: [], ...nobody };
  }
  const { id, version, shareId, hostCartId: hostId } = found.cart;
  const rows = await db
    .select({ dish: dishes, quantity: cartItems.quantity, cart: carts, profile: profiles })
    .from(cartItems)
    .innerJoin(dishes, eq(dishes.id, cartItems.dishId))
    .innerJoin(carts, eq(carts.id, cartItems.cartId))
    .innerJoin(profiles, eq(profiles.userId, carts.userId))
    .where(or(eq(carts.id, id), eq(carts.hostCartId, id)))
    .orderBy(asc(carts.id), asc(dishes.id));
  const byCart = Map.groupBy(rows, ({ cart }) => cart.id);
  const lines = byCart.get(id) ?? [];
  byCart.delete(id);
  const friends = [...byCart.values()].flatMap((theirs) =>
    theirs.slice(0, 1).map(({ cart, profile: { diet, allergens } }) => {
      return { userId: cart.userId, name: cart.nickname ?? "", diet, allergens, lines: theirs };
    }),
  );
  return { id, version, restaurant: found.restaurant, lines, friends, shareId, hostId };
}

const nextVersion = sql`${carts.version} + 1`;

/**
 * Every cart change goes through here so that the version always moves with it. A friend's change
 * moves the host's version, because it voids what the host was about to say yes to.
 */
export async function markCartChanged(tx: Database, cart: Cart, restaurantId: string | null) {
  await tx.update(carts).set({ restaurantId, version: nextVersion }).where(eq(carts.id, cart.id));
  if (cart.hostId)
    await tx.update(carts).set({ version: nextVersion }).where(eq(carts.id, cart.hostId));
}

export async function emptyCart(tx: Database, cart: Cart) {
  if (cart.friends.length > 0) {
    throw new DomainError(
      "GROUP_ORDER",
      `${cart.friends.map(({ name }) => name).join(", ")} ordered along in your group. Keep a dish from ${cart.restaurant?.name}, or stop the group order first.`,
    );
  }
  await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
  await markCartChanged(tx, cart, null);
}

/** Empties these carts and takes them out of their group. */
export async function clearCarts(tx: Database, which: SQL | undefined) {
  const cleared = await tx
    .update(carts)
    .set({ restaurantId: null, shareId: null, hostCartId: null, version: nextVersion })
    .where(which)
    .returning({ id: carts.id });
  const ids = cleared.map(({ id }) => id);
  if (ids.length > 0) await tx.delete(cartItems).where(inArray(cartItems.cartId, ids));
}

export function presentLine(id: string, name: string, price: number, quantity: number) {
  return { dish_id: id, name, price, quantity, line_total: price * quantity };
}
export const presentLines = (lines: CartLine[]) =>
  lines.map(({ dish, quantity }) => presentLine(dish.id, dish.name, dish.price, quantity));

export const costOf = (lines: CartLine[]): number =>
  cartTotal(lines.map(({ dish, quantity }) => ({ price: dish.price, quantity })));

/** What the kitchen gets. Two people in a group can want the same dish. */
export function allLines({ lines, friends }: Cart): CartLine[] {
  const all = new Map<string, CartLine>();
  for (const { dish, quantity } of [...lines, ...friends.flatMap((friend) => friend.lines)]) {
    all.set(dish.id, { dish, quantity: quantity + (all.get(dish.id)?.quantity ?? 0) });
  }
  return [...all.values()];
}

export const totalOf = (cart: Cart): number => costOf(allLines(cart));

/** The slowest dish decides, because one order arrives together. */
export function etaOf(cart: Cart, customer: Customer): number | null {
  const { restaurant } = cart;
  const lines = allLines(cart);
  if (!restaurant || lines.length === 0) return null;
  const prepMinutes = lines.map(({ dish }) => dish.prep_minutes);
  return deliveryEtaMinutes(prepMinutes, restaurant, customer.location);
}

export function presentCart(
  cart: Cart,
  customer: Customer,
  restrictions = restrictionsFor(customer),
): CartView {
  const { restaurant, lines, friends, shareId } = cart;
  const { group } = customer;
  const eta = etaOf(cart, customer);
  return {
    restaurant: restaurant && { restaurant_id: restaurant.id, name: restaurant.name },
    items: presentLines(lines),
    friends: friends.map(({ name, lines }) => ({
      name,
      items: presentLines(lines),
      total: costOf(lines),
    })),
    group: shareId
      ? { group_id: shareId, role: "host", host: "" }
      : group && { group_id: group.id, role: "friend", host: group.host },
    total: totalOf(cart),
    eta_minutes: eta,
    travel_minutes:
      eta === null || !restaurant ? null : travelMinutes(restaurant, customer.location),
    address: customer.address,
    budget: customer.budget,
    notes: lines.length > 0 ? verificationNotes(restrictions) : [],
  };
}
