import { randomBytes } from "node:crypto";
import {
  assertConfirmation,
  CONFIRMATION_TTL_MS,
  DomainError,
  explainReconfirmation,
  needsSecondAsk,
  type OrderTerms,
  type PlaceOrderView,
  type PreviewInput,
  type PreviewView,
  type Restaurant,
  type Restrictions,
  rupees,
  sameOrderTerms,
  type TighterRestrictions,
} from "@twiggy/core";
import { type Database, schema } from "@twiggy/database";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { type Access, assertWithinLimit } from "../access-tokens/service.ts";
import type { Context } from "../context.ts";
import { type Customer, hostName, loadCustomer, restrictionsFor } from "../profiles/customer.ts";
import {
  allLines,
  type Cart,
  clearCarts,
  costOf,
  etaOf,
  lockCart,
  presentCart,
  totalOf,
} from "./cart-store.ts";
import { loadOrder, reasonsFor } from "./orders.ts";
import { assertOrderable, assertTotal } from "./rules.ts";

const { carts, orderConfirmations, orderItems, orderShares, orders, user } = schema;

/** A login on the website itself. */
const ON_THE_WEBSITE: Access = { via: "website", canOrder: true, token: null };

const newId = (prefix: string) => `${prefix}_${randomBytes(16).toString("base64url")}`;

/** Only the host of a group order gets past this. Checks every line again, because menus and profiles can change after a dish was added. */
function assertCartOrderable(
  cart: Cart,
  customer: Customer,
  restrictions: Restrictions,
): asserts cart is Cart & { restaurant: Restaurant } {
  const { restaurant, lines, friends } = cart;
  if (!restaurant || lines.length === 0) {
    throw new DomainError("CART_EMPTY", "The cart is empty.");
  }
  if (customer.group) {
    const { host } = customer.group;
    throw new DomainError(
      "GROUP_ORDER",
      `Your dishes are in ${host}’s group order, and ${host} places it. Your part is ${rupees(totalOf(cart))}.`,
    );
  }
  for (const { dish } of lines) assertOrderable(dish, restaurant, customer, restrictions);
  // Friends eat their own dishes, so their own profiles count.
  for (const friend of friends) {
    const theirs = restrictionsFor(friend);
    for (const { dish } of friend.lines) assertOrderable(dish, restaurant, customer, theirs);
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
  expiresAt: Date,
  isSecondAsk: boolean,
) {
  const id = newId("cnf");
  await tx
    .insert(orderConfirmations)
    .values({ id, ...terms, diet, allergens, isSecondAsk, expiresAt });
  return { confirmation_id: id, expires_at: expiresAt.toISOString() };
}

export function previewOrder(
  { db, now }: Context,
  userId: string,
  input: PreviewInput,
  access = ON_THE_WEBSITE,
): Promise<PreviewView> {
  return db.transaction(async (tx) => {
    const cart = await lockCart(tx, userId);
    const time = now();
    const customer = await loadCustomer(tx, userId);
    const restrictions = restrictionsFor(customer, input);
    assertCartOrderable(cart, customer, restrictions);
    const terms = termsOf(cart, customer);
    assertTotal(terms.total, input.max_total);
    await assertWithinLimit(tx, access, terms.total);
    const reasons = await reasonsFor(tx, cart, terms, customer.budget, time);
    // Only a first yes can create a pending second ask. Placing an order advances the cart version.
    const pending = reasons.length
      ? await tx
          .select()
          .from(orderConfirmations)
          .where(
            and(
              eq(orderConfirmations.userId, userId),
              eq(orderConfirmations.cartVersion, cart.version),
              eq(orderConfirmations.isSecondAsk, true),
              isNull(orderConfirmations.usedAt),
              gt(orderConfirmations.expiresAt, time),
            ),
          )
      : [];
    const second = pending.find((row) => sameOrderTerms(row, terms));
    const expiresAt = second?.expiresAt ?? new Date(time.getTime() + CONFIRMATION_TTL_MS);
    const preview = {
      ...presentCart(cart, customer, restrictions),
      ...(await issueConfirmation(tx, terms, input, expiresAt, !!second)),
      asks_again_because: reasons,
      is_second_ask: !!second,
    };
    const warning = second
      ? "This is the second ask. Wait for a second yes."
      : "A second yes will be needed.";
    return {
      ...preview,
      next_step:
        "Show the items, total and address, then wait for the user to say yes before place_order." +
        (reasons.length ? ` ${warning} ${explainReconfirmation(preview)}` : ""),
    };
  });
}

export function placeOrder(
  { db, now }: Context,
  userId: string,
  confirmationId: string,
  access = ON_THE_WEBSITE,
): Promise<PlaceOrderView> {
  return db.transaction(async (tx) => {
    // The cart lock makes simultaneous requests wait here and then find the id already used.
    const cart = await lockCart(tx, userId);
    const time = now();
    const customer = await loadCustomer(tx, userId);
    const [found] = await tx
      .select({ confirmation: orderConfirmations, orderId: orders.id })
      .from(orderConfirmations)
      .leftJoin(orders, eq(orders.confirmationId, orderConfirmations.id))
      .where(eq(orderConfirmations.id, confirmationId));
    const confirmation = found?.confirmation ?? null;
    const terms = termsOf(cart, customer);
    assertConfirmation(confirmation, terms, time, found?.orderId);
    const extra: TighterRestrictions = {
      ...(confirmation.diet && { diet: confirmation.diet }),
      ...(confirmation.allergens && { exclude_allergens: confirmation.allergens }),
    };
    const restrictions = restrictionsFor(customer, extra);
    assertCartOrderable(cart, customer, restrictions);
    await assertWithinLimit(tx, access, terms.total);

    await tx
      .update(orderConfirmations)
      .set({ usedAt: time })
      .where(eq(orderConfirmations.id, confirmation.id));

    const reasons = await reasonsFor(tx, cart, terms, customer.budget, time);
    if (needsSecondAsk(confirmation, reasons)) {
      const expiresAt = new Date(time.getTime() + CONFIRMATION_TTL_MS);
      const second = {
        ...presentCart(cart, customer, restrictions),
        ...(await issueConfirmation(tx, terms, extra, expiresAt, true)),
        asks_again_because: reasons,
      };
      return {
        outcome: "needs_second_yes",
        order_id: null,
        status: null,
        total: terms.total,
        confirmation_id: second.confirmation_id,
        order: null,
        second_confirmation: second,
        next_step: `Nothing was ordered. ${explainReconfirmation(second)} Explain why and call place_order with the new id only after a second yes.`,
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
      shareId: cart.shareId,
      approvedVia: access.via,
      askedTwiceBecause: confirmation.isSecondAsk ? reasons : [],
      assistant: access.token?.name ?? null,
      accessTokenId: access.token?.id ?? null,
    });
    await tx.insert(orderItems).values(
      allLines(cart).map(({ dish, quantity }) => ({
        orderId,
        dishId: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
      })),
    );
    if (cart.friends.length > 0) {
      const [me] = await tx.select({ name: user.name }).from(user).where(eq(user.id, userId));
      const host = { userId, name: hostName(me?.name ?? ""), lines: cart.lines };
      await tx.insert(orderShares).values(
        [host, ...cart.friends].map((person) => ({
          orderId,
          userId: person.userId,
          name: person.name,
          total: costOf(person.lines),
        })),
      );
    }
    await clearCarts(tx, or(eq(carts.id, cart.id), eq(carts.hostCartId, cart.id)));
    const order = await loadOrder(tx, userId, orderId, time);
    return {
      outcome: "placed",
      order_id: order.order_id,
      status: order.status,
      total: order.total,
      confirmation_id: null,
      order,
      second_confirmation: null,
      next_step: "Tell the user the order is placed. Use track_order for its status.",
    };
  });
}
