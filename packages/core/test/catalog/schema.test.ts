import { expect, test } from "vitest";
import { dishes, restaurants } from "../dataset.ts";

test("the official dataset matches the schemas and is complete", () => {
  expect(restaurants).toHaveLength(120);
  expect(dishes).toHaveLength(3_000);
  const ids = new Set(restaurants.map((restaurant) => restaurant.id));
  expect(dishes.filter((dish) => !ids.has(dish.restaurant_id))).toEqual([]);
});
