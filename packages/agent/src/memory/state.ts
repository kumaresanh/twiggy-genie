import type { CartView, MenuView, OrderView, SearchView } from "@twiggy/core";
import type { Avoid, Wishes } from "../policy/limits.ts";

/** A dish from a real result in this chat. Genie can add only these, so an invented id goes nowhere. */
export interface KnownDish {
  dish_id: string;
  name: string;
  price: number;
  spice_level: number | null;
  eta_minutes: number | null;
  restaurant: string;
}

/** What a conversation remembers between messages, besides the messages. Stored as JSON. */
export interface ConversationState {
  avoid: Avoid;
  /** A reply like "peanuts" answers the safety question, even after another unclear turn. */
  askingAllergy: boolean;
  wishes: Wishes;
  /** Confirmation id of the preview the user can say yes to. Any other answer removes it. */
  waitingFor: string | null;
  known: KnownDish[];
  /** The dishes of the latest search in the order the page lists them, for "the second one". */
  shown: string[];
  /** The user asked to cancel, and Genie still has to learn which order. */
  cancelling: boolean;
  /** A dish did not go in because the cart holds another restaurant's food. */
  replacing: boolean;
}

export const NEW_CONVERSATION: ConversationState = {
  avoid: { diet: null, allergens: [] },
  wishes: {},
  askingAllergy: false,
  waitingFor: null,
  known: [],
  shown: [],
  cancelling: false,
  replacing: false,
};

const MAX_KNOWN = 80;

/** Newer facts about a dish replace older ones, and the oldest dishes are forgotten first. */
export function remember(known: KnownDish[], found: KnownDish[]): KnownDish[] {
  const byId = new Map(known.map((dish) => [dish.dish_id, dish]));
  for (const dish of found) {
    const before = byId.get(dish.dish_id);
    byId.delete(dish.dish_id);
    byId.set(dish.dish_id, {
      ...dish,
      spice_level: dish.spice_level ?? before?.spice_level ?? null,
      eta_minutes: dish.eta_minutes ?? before?.eta_minutes ?? null,
    });
  }
  return [...byId.values()].slice(-MAX_KNOWN);
}

type ListedDish = Omit<KnownDish, "restaurant">;

const listed = (restaurant: string, dishes: ListedDish[]): KnownDish[] =>
  dishes.map(({ dish_id, name, price, spice_level, eta_minutes }) => ({
    dish_id,
    name,
    price,
    spice_level,
    eta_minutes,
    restaurant,
  }));

export function dishesInSearch({ restaurants }: SearchView): KnownDish[] {
  return restaurants.flatMap(({ name, dishes }) => listed(name, dishes));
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
