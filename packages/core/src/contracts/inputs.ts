import { z } from "zod";
import { DIETS } from "../dietary/diet.ts";
import { MAX_QUANTITY } from "../ordering/pricing.ts";

/** Request shapes shared by the REST API and the MCP tools. */

const restaurantId = z.string().describe("Restaurant id, for example R001");
const dishId = z.string().describe("Dish id, for example D0001");

/** Extra limits for one request. They are added to the saved profile and can only tighten it. */
const tighterRestrictions = {
  diet: z.enum(DIETS).optional().describe("Stricter diet for this request only"),
  exclude_allergens: z
    .array(z.string().max(40))
    .max(20)
    .optional()
    .describe("More allergens to avoid, on top of the user's profile"),
};

const eta = z.number().positive().optional().describe("Latest delivery, in minutes from now");
const spice = {
  min_spice: z.number().int().min(0).max(5).optional().describe("3 or more is spicy"),
  max_spice: z.number().int().min(0).max(5).optional().describe("2 or less is mild"),
};
const maxTotal = z.number().positive().optional();

/** What the user asked for. The change is refused, and the cart kept, when it does not fit. */
const wanted = {
  max_total: maxTotal.describe("Refuse if the cart would cost more than this many rupees"),
  max_eta_minutes: eta,
  ...spice,
  ...tighterRestrictions,
};

export const searchInput = z.object({
  query: z.string().max(200).optional().describe("Dish, cuisine or restaurant words"),
  cuisine: z.string().max(60).optional().describe("For example Chinese or South Indian"),
  veg: z.boolean().optional().describe("Only vegetarian dishes"),
  max_price: z.number().positive().optional().describe("Highest price of one dish, in rupees"),
  min_rating: z.number().min(0).max(5).optional().describe("Lowest restaurant rating"),
  max_eta_minutes: eta,
  ...spice,
  limit: z.number().int().min(1).max(20).default(5).describe("How many restaurants to return"),
  ...tighterRestrictions,
});

export const menuInput = z.object({ restaurant_id: restaurantId });

export const addToCartInput = z.object({
  dish_id: dishId,
  quantity: z.number().int().min(1).max(MAX_QUANTITY).default(1),
  replace_cart: z
    .boolean()
    .default(false)
    .describe("Empty a cart from another restaurant first. Ask the user before using this"),
  replaces_dish_id: dishId
    .optional()
    .describe("Swap: take this dish out of the cart in the same step"),
  ...wanted,
});

export const updateCartItemInput = z.object({
  dish_id: dishId,
  quantity: z.number().int().min(0).max(MAX_QUANTITY).describe("New quantity. 0 removes the dish"),
  ...wanted,
});

export const previewInput = z.object({
  max_total: maxTotal.describe("Refuse the preview if the total is above this many rupees"),
  ...tighterRestrictions,
});

export const placeOrderInput = z.object({
  confirmation_id: z.string().describe("Id from preview_order, used after the user says yes"),
});

export const noInput = z.object({});

export const orderInput = z.object({ order_id: z.string().describe("Id from place_order") });

export type SearchInput = z.infer<typeof searchInput>;
export type AddToCartInput = z.infer<typeof addToCartInput>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemInput>;
export type PreviewInput = z.infer<typeof previewInput>;
export type WantedLimits = Pick<
  AddToCartInput,
  "max_total" | "max_eta_minutes" | "min_spice" | "max_spice"
>;
export type TighterRestrictions = Pick<SearchInput, "diet" | "exclude_allergens">;
