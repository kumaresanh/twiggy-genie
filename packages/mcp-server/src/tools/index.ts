import type { RegisterTool } from "../tool.ts";
import { addToCart } from "./add-to-cart.ts";
import { cancelOrder } from "./cancel-order.ts";
import { getMenu } from "./get-menu.ts";
import { getPastOrders } from "./get-past-orders.ts";
import { placeOrder } from "./place-order.ts";
import { previewOrder } from "./preview-order.ts";
import { searchRestaurants } from "./search-restaurants.ts";
import { shareCart } from "./share-cart.ts";
import { trackOrder } from "./track-order.ts";
import { updateCartItem } from "./update-cart-item.ts";
import { viewCart } from "./view-cart.ts";

export function tools(canOrder: boolean): readonly RegisterTool[] {
  return [
    searchRestaurants,
    getMenu,
    addToCart,
    updateCartItem,
    viewCart,
    shareCart,
    previewOrder,
    ...(canOrder ? [placeOrder, cancelOrder] : []),
    trackOrder,
    getPastOrders,
  ];
}
