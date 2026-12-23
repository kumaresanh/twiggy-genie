import type { CartView } from "@twiggy/core";
import { request } from "../../components/ui/request.ts";

export function addDish(
  dish_id: string,
  quantity: number,
  replace_cart: boolean,
  chat_id?: string,
) {
  return request<CartView>("cart/items", "POST", { dish_id, quantity, replace_cart, chat_id });
}

export function setQuantity(dish_id: string, quantity: number, chat_id?: string) {
  return request<CartView>(`cart/items/${dish_id}`, "PATCH", { quantity, chat_id });
}
