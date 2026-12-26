import type { CartView, MenuView, OrderView, SearchView } from "@twiggy/core";
import type { Change } from "../policy/cart-change.ts";
import type { Avoid, Wishes } from "../policy/limits.ts";
import type { Offer } from "../policy/offer.ts";

/** A dish from a real result in this chat. Genie can add only these, so an invented id goes nowhere. */
export interface KnownDish {
  dish_id: string;
  name: string;
  price: number;
  spice_level: number | null;
  eta_minutes: number | null;
  /** Like the allergens, only a menu or a search tells it. */
  rating?: number;
  /** As the menu lists them. Missing when only a cart or an order named the dish. */
  allergens?: string[];
  restaurant: string;
}

/**
 * The one question that Genie's last reply left open. There is room for only one, so a plain "yes"
 * never means two things. Only the next message can answer it, except for the allergy.
 */
export type OpenQuestion =
  | { about: "preview"; confirmation_id: string }
  /** "Which order should I cancel?" */
  | { about: "cancel"; order_ids: string[] }
  | { about: "offer"; offer: Offer }
  /** "Which one should I remove?" */
  | { about: "line"; change: Change }
  | { about: "allergy" };

/** What a conversation remembers between messages, besides the messages. Stored as JSON. */
export interface ConversationState {
  avoid: Avoid;
  wishes: Wishes;
  open: OpenQuestion | null;
  known: KnownDish[];
  /** The dishes of the latest search in the order the page lists them, for "the second one". */
  shown: string[];
}

export const NEW_CONVERSATION: ConversationState = {
  avoid: { diet: null, allergens: [] },
  wishes: {},
  open: null,
  known: [],
  shown: [],
};

const MAX_KNOWN = 80;

/** Newer facts about a dish replace older ones, and the oldest dishes are forgotten first. */
export function remember(known: KnownDish[], found: KnownDish[]): KnownDish[] {
  const byId = new Map(known.map((dish) => [dish.dish_id, dish]));
  for (const dish of found) {
    const before = byId.get(dish.dish_id);
    byId.delete(dish.dish_id);
    byId.set(dish.dish_id, {
      ...before,
      ...dish,
      spice_level: dish.spice_level ?? before?.spice_level ?? null,
      eta_minutes: dish.eta_minutes ?? before?.eta_minutes ?? null,
    });
  }
  return [...byId.values()].slice(-MAX_KNOWN);
}

type ListedDish = Omit<KnownDish, "restaurant">;

const listed = (restaurant: string, dishes: ListedDish[]): KnownDish[] =>
  dishes.map(({ dish_id, name, price, spice_level, eta_minutes, rating, allergens }) => ({
    dish_id,
    name,
    price,
    spice_level,
    eta_minutes,
    ...(rating !== undefined && { rating }),
    ...(allergens && { allergens }),
    restaurant,
  }));

export function dishesInSearch({ restaurants }: SearchView): KnownDish[] {
  return restaurants.flatMap(({ name, dishes }) => listed(name, dishes));
}

/** The dishes that miss only one wish. They are not on the list, but a "yes" can take one. */
export function dishesNearby({ nearest }: SearchView): KnownDish[] {
  return nearest.flatMap(({ dish, restaurant }) => listed(restaurant.name, [dish]));
}

export function dishesInMenu({ restaurant, dishes }: MenuView): KnownDish[] {
  return listed(
    restaurant.name,
    dishes.filter((dish) => dish.orderable),
  );
}

/** Carts and past orders do not say how hot a dish is or how long it takes. */
export function dishesInOrder({ restaurant, items }: CartView | OrderView): KnownDish[] {
  return listed(
    restaurant?.name ?? "",
    items.map((item) => ({ ...item, spice_level: null, eta_minutes: null })),
  );
}
