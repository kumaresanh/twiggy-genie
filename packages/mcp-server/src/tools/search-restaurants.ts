import { searchInput, searchView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const searchRestaurants = defineTool({
  name: "search_restaurants",
  title: "Search restaurants",
  effect: "read",
  description:
    "Find open restaurants and matching dishes that deliver to the user. The user's diet and allergens are always applied. Use the returned dish ids with add_to_cart.",
  input: searchInput,
  output: searchView,
  run: (commerce, userId, input) => commerce.searchRestaurants(userId, input),
});
