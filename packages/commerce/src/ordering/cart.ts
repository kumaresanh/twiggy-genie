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
  etaOf,
  lockCart,
  markCartChanged,
  presentCart,
  readCart,
  totalOf,
} from "./cart-store.ts";
import { loadOrder } from "./orders.ts";
import { assertOrderable, assertWanted } from "./rules.ts";

/** People read this too, so it names no id. */
const NOT_IN_CART = "That dish is not in the cart.";

const { cartItems, dishes, restaurants } = schema;

/** Replace the cart atomically. A single blocked dish leaves the original cart intact. */
export function orderAgain(
  { db, now }: Context,
  userId: string,
  orderId: string,
  replace: boolean,
) {
  return db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    const customer = await loadCustomer(tx, userId);
    const order = await loadOrder(tx, userId, orderId, now());
    if (cart.restaurant && !replace)
      throw new DomainError(
        "CART_RESTAURANT_CONFLICT",
        `Replace your current cart from ${cart.restaurant.name} with this order?`,
      );
    await emptyCart(tx, cart);
    for (const item of order.items) {
      const { dish, restaurant } = await loadDish(tx, item.dish_id);
      assertOrderable(dish, restaurant, customer, restrictionsFor(customer));
      await saveQuantity(tx, cart.id, dish.id, item.quantity);
    }
    await markCartChanged(tx, cart, order.restaurant.restaurant_id);
    return presentCart(await readCart(tx, userId), customer);
  });
}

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

const removeLine = (tx: Database, cartId: string, dishId: string) =>
  tx.delete(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.dishId, dishId)));

export function addToCart(
  { db }: Context,
  userId: string,
  input: AddToCartInput,
): Promise<CartView> {
  return db.transaction(async (tx) => {
    let cart = await lockCart(tx, userId);
    const customer = await loadCustomer(tx, userId);
    const { dish, restaurant } = await loadDish(tx, input.dish_id);
    if (input.restaurant_id !== undefined && input.restaurant_id !== restaurant.id) {
      throw new DomainError(
        "INVALID_INPUT",
        `Check restaurant_id: ${dish.id} ${dish.name} is from ${restaurant.id} ${restaurant.name}.`,
      );
    }
    const restrictions = restrictionsFor(customer, input);
    assertOrderable(dish, restaurant, customer, restrictions);

    const { replaces_dish_id: replaced } = input;
    if (replaced !== undefined) {
      if (quantityIn(cart, replaced) === 0) {
        throw new DomainError("DISH_NOT_FOUND", NOT_IN_CART);
      }
      await removeLine(tx, cart.id, replaced);
      cart = { ...cart, lines: cart.lines.filter((line) => line.dish.id !== replaced) };
    }
    if (cart.restaurant && cart.restaurant.id !== restaurant.id && cart.lines.length > 0) {
      if (!input.replace_cart) {
        throw new DomainError(
          "CART_RESTAURANT_CONFLICT",
          `The cart already has dishes from ${cart.restaurant.name}. One order can only come from one restaurant.`,
        );
      }
      await emptyCart(tx, cart);
      cart = { ...cart, lines: [] };
    }
    await saveQuantity(tx, cart.id, dish.id, quantityIn(cart, dish.id) + input.quantity);
    await markCartChanged(tx, cart, restaurant.id);
    const changed = await readCart(tx, userId);
    // Checked last, on the real result. A refusal undoes the whole transaction.
    assertWanted(dish, { total: totalOf(changed), etaMinutes: etaOf(changed, customer) }, input);
    return presentCart(changed, customer, restrictions);
  });
}

export function updateCartItem(
  { db }: Context,
  userId: string,
  { dish_id, quantity, ...limits }: UpdateCartItemInput,
): Promise<CartView> {
  return db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    const customer = await loadCustomer(tx, userId);
    const line = cart.lines.find(({ dish }) => dish.id === dish_id);
    if (!line || !cart.restaurant) {
      throw new DomainError("DISH_NOT_FOUND", NOT_IN_CART);
    }
    if (quantity > 0) {
      await saveQuantity(tx, cart.id, dish_id, quantity);
      await markCartChanged(tx, cart, cart.restaurant.id);
    } else if (cart.lines.length === 1) {
      await emptyCart(tx, cart);
    } else {
      await removeLine(tx, cart.id, dish_id);
      await markCartChanged(tx, cart, cart.restaurant.id);
    }
    const changed = await readCart(tx, userId);
    // Less food is always allowed. More of it is checked like a new dish.
    if (quantity > line.quantity) {
      const restrictions = restrictionsFor(customer, limits);
      assertOrderable(line.dish, cart.restaurant, customer, restrictions);
      const after = { total: totalOf(changed), etaMinutes: etaOf(changed, customer) };
      assertWanted(line.dish, after, limits);
    }
    return presentCart(changed, customer);
  });
}
