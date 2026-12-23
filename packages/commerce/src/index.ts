import type { Database } from "@twiggy/database";
import {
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
import { cancelOrder, listOrders, trackOrder } from "./ordering/orders.ts";
import { loadCustomer } from "./profiles/customer.ts";
import { saveProfile } from "./profiles/service.ts";

/** Everything Twiggy can do. REST routes and MCP tools both call this and nothing deeper. */
export function createCommerce(db: Database, now: () => Date = () => new Date()) {
  const context: Context = { db, catalog: new CatalogCache(db), now };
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
    getProfile: bind(({ db }, userId: string) => loadCustomer(db, userId)),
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
