import { randomBytes } from "node:crypto";
import {
  assertConfirmation,
  CONFIRMATION_TTL_MS,
  DomainError,
  needsSecondAsk,
  type OrderTerms,
  type PlaceOrderView,
  type PreviewInput,
  type PreviewView,
  type Restaurant,
  type Restrictions,
  reconfirmReasons,
  type TighterRestrictions,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { eq } from "drizzle-orm";
import type { Context } from "../context.ts";
import { type Customer, loadCustomer, restrictionsFor } from "../profiles/customer.ts";
import { type Cart, emptyCart, etaOf, lockCart, presentCart, totalOf } from "./cart-store.ts";
import { loadOrder } from "./orders.ts";
import { assertOrderable, assertTotal } from "./rules.ts";

const { orderConfirmations, orderItems, orders } = schema;

const newId = (prefix: string) => `${prefix}_${randomBytes(16).toString("base64url")}`;

/** Checks every line again, because menus and profiles can change after a dish was added. */
function assertCartOrderable(
  cart: Cart,
  customer: Customer,
  restrictions: Restrictions,
): asserts cart is Cart & { restaurant: Restaurant } {
  if (!cart.restaurant || cart.lines.length === 0) {
    throw new DomainError("CART_EMPTY", "The cart is empty.");
  }
  for (const { dish } of cart.lines) {
    assertOrderable(dish, cart.restaurant, customer.location, restrictions);
  }
}

function termsOf(cart: Cart, customer: Customer): OrderTerms {
  return {
    userId: customer.userId,
    cartId: cart.id,
    cartVersion: cart.version,
    total: totalOf(cart),
    address: customer.address,
    ...customer.location,
  };
}

async function issueConfirmation(
  tx: Database,
  terms: OrderTerms,
  { diet, exclude_allergens: allergens }: TighterRestrictions,
  now: Date,
  isSecondAsk: boolean,
) {
  const id = newId("cnf");
  const expiresAt = new Date(now.getTime() + CONFIRMATION_TTL_MS);
  await tx
    .insert(orderConfirmations)
    .values({ id, ...terms, diet, allergens, isSecondAsk, expiresAt });
  return { confirmation_id: id, expires_at: expiresAt.toISOString() };
}

export function previewOrder(
  { db, now }: Context,
  userId: string,
  input: PreviewInput,
): Promise<PreviewView> {
  return db.transaction(async (tx) => {
    const customer = await loadCustomer(tx, userId);
    const cart = await lockCart(tx, userId);
    const restrictions = restrictionsFor(customer, input);
    assertCartOrderable(cart, customer, restrictions);
    const terms = termsOf(cart, customer);
    assertTotal(terms.total, input.max_total);
    const reasons = reconfirmReasons(terms.total, customer.budget);
    return {
      ...presentCart(cart, customer, restrictions),
      ...(await issueConfirmation(tx, terms, input, now(), false)),
      asks_again_because: reasons,
      next_step:
        "Show the items, total and address, then wait for the user to say yes before place_order.",
    };
  });
}

export function placeOrder(
  { db, now }: Context,
  userId: string,
  confirmationId: string,
): Promise<PlaceOrderView> {
  return db.transaction(async (tx) => {
    const time = now();
    const customer = await loadCustomer(tx, userId);
    // The cart lock makes simultaneous requests wait here and then find the id already used.
    const cart = await lockCart(tx, userId);
    const [confirmation = null] = await tx
      .select()
      .from(orderConfirmations)
      .where(eq(orderConfirmations.id, confirmationId));
    const terms = termsOf(cart, customer);
    assertConfirmation(confirmation, terms, time);
    const extra: TighterRestrictions = {
      ...(confirmation.diet && { diet: confirmation.diet }),
      ...(confirmation.allergens && { exclude_allergens: confirmation.allergens }),
    };
    assertCartOrderable(cart, customer, restrictionsFor(customer, extra));

    await tx
      .update(orderConfirmations)
      .set({ usedAt: time })
      .where(eq(orderConfirmations.id, confirmation.id));

    const reasons = reconfirmReasons(terms.total, customer.budget);
    if (needsSecondAsk(confirmation, reasons)) {
      return {
        outcome: "needs_second_yes",
        order: null,
        second_confirmation: {
          ...presentCart(cart, customer),
          ...(await issueConfirmation(tx, terms, extra, time, true)),
          asks_again_because: reasons,
        },
        next_step: `Nothing was ordered. Tell the user the total is ₹${terms.total}, ask again, and call place_order with the new id only after a second yes.`,
      };
    }

    const orderId = newId("ord");
    await tx.insert(orders).values({
      id: orderId,
      userId,
      restaurantId: cart.restaurant.id,
      confirmationId: confirmation.id,
      total: terms.total,
      address: terms.address,
      etaMinutes: etaOf(cart, customer) ?? 0,
      placedAt: time,
    });
    await tx.insert(orderItems).values(
      cart.lines.map(({ dish, quantity }) => ({
        orderId,
        dishId: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
      })),
    );
    await emptyCart(tx, cart.id);
    return {
      outcome: "placed",
      order: await loadOrder(tx, userId, orderId, time),
      second_confirmation: null,
      next_step: "Tell the user the order is placed. Use track_order for its status.",
    };
  });
}
