import type { RegisterTool } from "../tool.ts";
import { addToCart } from "./add-to-cart.ts";
import { cancelOrder } from "./cancel-order.ts";
import { getMenu } from "./get-menu.ts";
import { getPastOrders } from "./get-past-orders.ts";
import { placeOrder } from "./place-order.ts";
import { previewOrder } from "./preview-order.ts";
import { searchRestaurants } from "./search-restaurants.ts";
import { trackOrder } from "./track-order.ts";
import { updateCartItem } from "./update-cart-item.ts";
import { viewCart } from "./view-cart.ts";

export const tools: readonly RegisterTool[] = [
  searchRestaurants,
  getMenu,
  addToCart,
  updateCartItem,
  viewCart,
  previewOrder,
  placeOrder,
  trackOrder,
  cancelOrder,
  getPastOrders,
];
