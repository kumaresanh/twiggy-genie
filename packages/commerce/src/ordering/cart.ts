import {
  type AddToCartInput,
  assertQuantity,
  type CartView,
  DomainError,
  type UpdateCartItemInput,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { and, eq } from "drizzle-orm";
import type { Context } from "../context.ts";
import { loadCustomer, restrictionsFor } from "../profiles/customer.ts";
import {
  type Cart,
  emptyCart,
  lockCart,
  markCartChanged,
  presentCart,
  readCart,
} from "./cart-store.ts";
import { assertOrderable } from "./rules.ts";

const { cartItems, dishes, restaurants } = schema;

export async function viewCart({ db }: Context, userId: string): Promise<CartView> {
  const [customer, cart] = await Promise.all([loadCustomer(db, userId), readCart(db, userId)]);
  return presentCart(cart, customer);
}

async function loadDish(db: Database, dishId: string) {
  const [found] = await db
    .select({ dish: dishes, restaurant: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurant_id))
    .where(eq(dishes.id, dishId));
  if (!found) throw new DomainError("DISH_NOT_FOUND", `There is no dish ${dishId}.`);
  return found;
}

const quantityIn = (cart: Cart, dishId: string) =>
  cart.lines.find(({ dish }) => dish.id === dishId)?.quantity ?? 0;

async function saveQuantity(tx: Database, cartId: string, dishId: string, quantity: number) {
  assertQuantity(quantity);
  await tx
    .insert(cartItems)
    .values({ cartId, dishId, quantity })
    .onConflictDoUpdate({ target: [cartItems.cartId, cartItems.dishId], set: { quantity } });
}

export function addToCart(
  { db }: Context,
  userId: string,
  input: AddToCartInput,
): Promise<CartView> {
  return db.transaction(async (tx) => {
    const customer = await loadCustomer(tx, userId);
    const { dish, restaurant } = await loadDish(tx, input.dish_id);
    assertOrderable(dish, restaurant, customer.location, restrictionsFor(customer, input));

    let cart = await lockCart(tx, userId);
    if (cart.restaurant && cart.restaurant.id !== restaurant.id) {
      if (!input.replace_cart) {
        throw new DomainError(
          "CART_RESTAURANT_CONFLICT",
          `The cart already has dishes from ${cart.restaurant.name}. One order can only come from one restaurant.`,
        );
      }
      await emptyCart(tx, cart.id);
      cart = { ...cart, lines: [] };
    }
    await saveQuantity(tx, cart.id, dish.id, quantityIn(cart, dish.id) + input.quantity);
    await markCartChanged(tx, cart.id, restaurant.id);
    return presentCart(await readCart(tx, userId), customer);
  });
}

export function updateCartItem(
  { db }: Context,
  userId: string,
  { dish_id, quantity }: UpdateCartItemInput,
): Promise<CartView> {
  return db.transaction(async (tx) => {
    const customer = await loadCustomer(tx, userId);
    const cart = await lockCart(tx, userId);
    const line = cart.lines.find(({ dish }) => dish.id === dish_id);
    if (!line || !cart.restaurant) {
      throw new DomainError("DISH_NOT_FOUND", `${dish_id} is not in the cart.`);
    }
    if (quantity > 0) {
      // The profile may have changed since the dish was added.
      assertOrderable(line.dish, cart.restaurant, customer.location, restrictionsFor(customer));
      await saveQuantity(tx, cart.id, dish_id, quantity);
      await markCartChanged(tx, cart.id, cart.restaurant.id);
    } else if (cart.lines.length === 1) {
      await emptyCart(tx, cart.id);
    } else {
      await tx
        .delete(cartItems)
        .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.dishId, dish_id)));
      await markCartChanged(tx, cart.id, cart.restaurant.id);
    }
    return presentCart(await readCart(tx, userId), customer);
  });
}
