import type { Coordinates, Dish, Restaurant } from "@twiggy/core";
import { allergensIn, deliveryEtaMinutes } from "@twiggy/core";

export function presentRestaurant(restaurant: Restaurant) {
  const { id, name, cuisine, city, rating, is_open, open_hours, description } = restaurant;
  return { restaurant_id: id, name, cuisine, city, rating, is_open, open_hours, description };
}

export function presentDish(dish: Dish, restaurant: Restaurant, address: Coordinates) {
  const { id, name, veg_type, spice_level, price, rating } = dish;
  return {
    dish_id: id,
    name,
    veg_type,
    spice_level,
    price,
    rating,
    allergens: [...allergensIn(dish)],
    eta_minutes: deliveryEtaMinutes([dish.prep_minutes], restaurant, address),
  };
}
