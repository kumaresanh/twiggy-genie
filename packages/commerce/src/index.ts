import { DomainError, explainReconfirmation } from "@twiggy/core";
import type { Database } from "@twiggy/database";
import {
  type Access,
  createEvalUser,
  issueAccessToken,
  listAccessTokens,
  resolveAccessToken,
  revokeAccessToken,
} from "./access-tokens/service.ts";
import { CatalogCache } from "./catalog/cache.ts";
import { listRestaurants } from "./catalog/list.ts";
import { getMenu } from "./catalog/menu.ts";
import { searchRestaurants } from "./catalog/search.ts";
import type { Context } from "./context.ts";
import { addToCart, orderAgain, updateCartItem, viewCart } from "./ordering/cart.ts";
import { placeOrder, previewOrder } from "./ordering/checkout.ts";
import { joinGroup, leaveGroup, shareCart, viewGroup } from "./ordering/group.ts";
import { cancelOrder, listOrders, trackOrder } from "./ordering/orders.ts";
import { loadProfile } from "./profiles/customer.ts";
import { saveProfile } from "./profiles/service.ts";

/** Everything Twiggy can do. REST routes and MCP tools both call this and nothing deeper. */
export function createCommerce(db: Database, now: () => Date = () => new Date(), site = "") {
  const context: Context = { db, catalog: new CatalogCache(db), now, site };
  const bind =
    <A extends unknown[], R>(useCase: (context: Context, ...args: A) => R) =>
    (...args: A) =>
      useCase(context, ...args);

  return {
    searchRestaurants: bind(searchRestaurants),
    listRestaurants: bind(listRestaurants),
    getMenu: bind(getMenu),
    viewCart: bind(viewCart),
    addToCart: bind(addToCart),
    orderAgain: bind(orderAgain),
    updateCartItem: bind(updateCartItem),
    previewOrder: bind(previewOrder),
    placeOrder: bind(placeOrder),
    trackOrder: bind(trackOrder),
    listOrders: bind(listOrders),
    cancelOrder: bind(cancelOrder),
    shareCart: bind(shareCart),
    viewGroup: bind(viewGroup),
    joinGroup: bind(joinGroup),
    leaveGroup: bind(leaveGroup),
    getProfile: bind(({ db }, userId: string) => loadProfile(db, userId)),
    saveProfile: bind(({ db }, userId: string, input: Parameters<typeof saveProfile>[2]) =>
      saveProfile(db, userId, input),
    ),
    issueAccessToken: bind(issueAccessToken),
    resolveAccessToken: bind(resolveAccessToken),
    listAccessTokens: bind(listAccessTokens),
    revokeAccessToken: bind(revokeAccessToken),
    createEvalUser: bind(createEvalUser),
  };
}

export type Commerce = ReturnType<typeof createCommerce>;

export const CART_ONLY = "Prepare the cart and let the user finish on the Twiggy website.";

export type { Access };

/** Bind who is asking once, without changing the shared service for other requests. */
export function commerceFor(shared: Commerce, access: Access): Commerce {
  const commerce: Commerce = {
    ...shared,
    previewOrder: (userId, input) => shared.previewOrder(userId, input, access),
    placeOrder: (userId, confirmationId) => shared.placeOrder(userId, confirmationId, access),
  };
  if (access.canOrder) return commerce;
  const refuse = async (): Promise<never> => {
    throw new DomainError(
      "ORDERING_DISABLED",
      `This token cannot place or cancel orders. ${CART_ONLY}`,
    );
  };
  return {
    ...commerce,
    placeOrder: refuse,
    cancelOrder: refuse,
    async previewOrder(userId, input) {
      const preview = await commerce.previewOrder(userId, input);
      const reason = explainReconfirmation(preview);
      const next_step = reason ? `${CART_ONLY} A second yes is needed. ${reason}` : CART_ONLY;
      return { ...preview, next_step };
    },
  };
}
