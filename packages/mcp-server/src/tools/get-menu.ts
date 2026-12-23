import { menuInput, menuView } from "@twiggy/core";
import { defineTool } from "../tool.ts";

export const getMenu = defineTool({
  name: "get_menu",
  title: "Get menu",
  effect: "read",
  description:
    "Full menu of one restaurant. Dishes the user cannot order are marked with orderable false and a reason.",
  input: menuInput,
  output: menuView,
  run: (commerce, userId, { restaurant_id }) => commerce.getMenu(userId, restaurant_id),
});
