import { randomUUID } from "node:crypto";
import {
  type CartView,
  cartTotal,
  type Dish,
  deliveryEtaMinutes,
  type Restaurant,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { asc, eq, sql } from "drizzle-orm";
import { type Customer, restrictionsFor, verificationNotes } from "../profiles/customer.ts";

const { carts, cartItems, dishes, restaurants } = schema;

interface CartLine {
  dish: Dish;
  quantity: number;
}

export interface Cart {
  id: string;
  version: number;
  restaurant: Restaurant | null;
  lines: CartLine[];
}

/** Locks the user's cart until the transaction ends, so two requests cannot edit or order it at once. */
export async function lockCart(tx: Database, userId: string): Promise<Cart> {
  await tx.insert(carts).values({ id: randomUUID(), userId }).onConflictDoNothing();
  await tx.select({ id: carts.id }).from(carts).where(eq(carts.userId, userId)).for("update");
  return readCart(tx, userId);
}

export async function readCart(db: Database, userId: string): Promise<Cart> {
  const [found] = await db
    .select({ cart: carts, restaurant: restaurants })
    .from(carts)
    .leftJoin(restaurants, eq(restaurants.id, carts.restaurantId))
    .where(eq(carts.userId, userId));
  if (!found) return { id: "", version: 0, restaurant: null, lines: [] };
  const lines = await db
    .select({ dish: dishes, quantity: cartItems.quantity })
    .from(cartItems)
    .innerJoin(dishes, eq(dishes.id, cartItems.dishId))
    .where(eq(cartItems.cartId, found.cart.id))
    .orderBy(asc(dishes.id));
  return { ...found.cart, restaurant: found.restaurant, lines };
}

/** Every cart change goes through here so that the version always moves with it. */
export async function markCartChanged(tx: Database, cartId: string, restaurantId: string | null) {
  await tx
    .update(carts)
    .set({ restaurantId, version: sql`${carts.version} + 1` })
    .where(eq(carts.id, cartId));
}

export async function emptyCart(tx: Database, cartId: string) {
  await tx.delete(cartItems).where(eq(cartItems.cartId, cartId));
  await markCartChanged(tx, cartId, null);
}

export function presentLine(id: string, name: string, price: number, quantity: number) {
  return { dish_id: id, name, price, quantity, line_total: price * quantity };
}

export function totalOf(cart: Cart): number {
  return cartTotal(cart.lines.map(({ dish, quantity }) => ({ price: dish.price, quantity })));
}

/** The slowest dish decides, because one order arrives together. */
export function etaOf({ restaurant, lines }: Cart, customer: Customer): number | null {
  if (!restaurant || lines.length === 0) return null;
  const prepMinutes = lines.map(({ dish }) => dish.prep_minutes);
  return deliveryEtaMinutes(prepMinutes, restaurant, customer.location);
}

export function presentCart(
  cart: Cart,
  customer: Customer,
  restrictions = restrictionsFor(customer),
): CartView {
  const { restaurant, lines } = cart;
  return {
    restaurant: restaurant && { restaurant_id: restaurant.id, name: restaurant.name },
    items: lines.map(({ dish, quantity }) => presentLine(dish.id, dish.name, dish.price, quantity)),
    total: totalOf(cart),
    eta_minutes: etaOf(cart, customer),
    address: customer.address,
    budget: customer.budget,
    notes: lines.length > 0 ? verificationNotes(restrictions) : [],
  };
}
