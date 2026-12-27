import { z } from "zod";
import { DIETS } from "../dietary/diet.ts";
import { DomainError } from "../errors.ts";
import { MAX_QUANTITY } from "../ordering/pricing.ts";
import { personName } from "../security/untrusted-text.ts";

/** Request shapes shared by the REST API and the MCP tools. */

/** PostgreSQL text cannot store NUL. Check even nested values before parsing strips fields. */
export function rejectNul(input: unknown): void {
  if (typeof input === "string" && input.includes("\0")) {
    throw new DomainError("INVALID_INPUT", "Remove the NUL character from the text.");
  }
  if (input && typeof input === "object") {
    for (const [key, value] of Object.entries(input)) {
      rejectNul(key);
      rejectNul(value);
    }
  }
}

const catalogId = z.string().trim().toUpperCase();
const restaurantId = catalogId.describe("Restaurant id, for example R001");
const dishId = catalogId.describe("Dish id, for example D0001");

/** Assistants send null for "not given", and numbers or booleans as text. "" and "abc" stay errors. */
const given = (value: unknown) => value ?? undefined;
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(given, schema.optional());
const digits = (value: unknown) =>
  typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : given(value);
const booleanText = (value: unknown) =>
  value === "true" ? true : value === "false" ? false : given(value);

/** Foods add up over a long chat with Genie, so this is far above what one person avoids. */
const MOST_AVOIDED = 100;

/** Extra limits for one request. They are added to the saved profile and can only tighten it. */
const tighterRestrictions = {
  diet: optional(z.enum(DIETS)).describe("Stricter diet for this request only"),
  exclude_allergens: optional(z.array(z.string().max(40)).max(MOST_AVOIDED)).describe(
    "More allergens to avoid, on top of the user's profile",
  ),
};

const positive = z.preprocess(digits, z.number().positive().optional());
const eta = positive.describe("Latest delivery, in minutes from now");
const spiceLevel = z.preprocess(digits, z.number().int().min(0).max(5).optional());
const spice = {
  min_spice: spiceLevel.describe("3 or more is spicy"),
  max_spice: spiceLevel.describe("2 or less is mild"),
};
const MAX_RESULTS = 20;

/** What the user asked for. The change is refused, and the cart kept, when it does not fit. */
const wanted = {
  max_total: positive.describe("Refuse if the cart would cost more than this many rupees"),
  max_eta_minutes: eta,
  ...spice,
  ...tighterRestrictions,
};

export const searchInput = z.object({
  query: optional(z.string().max(200)).describe("Dish, cuisine or restaurant words"),
  cuisine: optional(z.string().max(60)).describe("For example Chinese or South Indian"),
  veg: z.preprocess(booleanText, z.boolean().optional()).describe("Only vegetarian dishes"),
  max_price: positive.describe("Highest price of one dish, in rupees"),
  min_rating: z
    .preprocess(digits, z.number().min(0).max(5).optional())
    .describe("Lowest rating, of the restaurant and of the dish"),
  max_eta_minutes: eta,
  ...spice,
  sort: optional(z.enum(["cheapest", "fastest", "top_rated"])).describe("What comes first"),
  limit: z
    .preprocess((value) => {
      const n = digits(value);
      return typeof n === "number" && Number.isInteger(n) ? Math.min(n, MAX_RESULTS) : n;
    }, z.number().int().min(1).max(MAX_RESULTS).default(5))
    .describe("How many restaurants to return"),
  ...tighterRestrictions,
});

export const menuInput = z.object({ restaurant_id: restaurantId });

export const addToCartInput = z.object({
  dish_id: dishId,
  restaurant_id: optional(restaurantId).describe(
    "If given, this must be the dish's own restaurant id",
  ),
  quantity: z.preprocess(digits, z.number().int().min(1).max(MAX_QUANTITY).default(1)),
  replace_cart: z
    .preprocess(booleanText, z.boolean().default(false))
    .describe("Empty a cart from another restaurant first. Ask the user before using this"),
  replaces_dish_id: optional(dishId).describe(
    "Swap: take this dish out of the cart in the same step",
  ),
  ...wanted,
});

export const updateCartItemInput = z.object({
  dish_id: dishId,
  quantity: z
    .preprocess(digits, z.number().int().min(0).max(MAX_QUANTITY))
    .describe("New quantity. 0 removes the dish"),
  ...wanted,
});

export const previewInput = z.object({
  max_total: positive.describe("Refuse the preview if the total is above this many rupees"),
  ...tighterRestrictions,
});

export const placeOrderInput = z.object({
  confirmation_id: z.string().describe("Id from preview_order, used after the user says yes"),
});

export const joinGroupInput = z.object({
  name: z.string().transform(personName).pipe(z.string().min(1, "Enter your name.")),
  replace_cart: z.boolean().default(false),
});

export const noInput = z.object({});

export const orderInput = z.object({ order_id: z.string().describe("Id from place_order") });

export type SearchInput = z.infer<typeof searchInput>;
export type AddToCartInput = z.infer<typeof addToCartInput>;
export type UpdateCartItemInput = z.infer<typeof updateCartItemInput>;
export type PreviewInput = z.infer<typeof previewInput>;
export type JoinGroupInput = z.infer<typeof joinGroupInput>;
export type WantedLimits = Pick<
  AddToCartInput,
  "max_total" | "max_eta_minutes" | "min_spice" | "max_spice"
>;
export type TighterRestrictions = Pick<SearchInput, "diet" | "exclude_allergens">;
