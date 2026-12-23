import { type Diet, parseSearchQuery, type SearchInput, stricterDiet } from "@twiggy/core";
import type { KnownDish } from "../memory/state.ts";

/** Safety limits from the chat. They hold until the chat ends, and add to the saved profile. */
export interface Avoid {
  diet: Diet | null;
  allergens: string[];
}

/** Wishes for the next dish. They hold until something is added to the cart. */
export interface Wishes {
  max_price?: number;
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  /** "Under 200 each" limits one plate. Otherwise a price covers everything the message adds. */
  perPlate?: boolean;
}

const PER_PLATE =
  /\b(?:each|per\s+(?:plate|person|head|dish|piece)|apiece|a\s+plate|ek\s+plate)\b/i;

export interface MessageLimits {
  avoid: Avoid;
  wishes: Wishes;
}

/** Reads the limits a person states in a message. The model can add to them but not drop them. */
export function readLimits(text: string): MessageLimits {
  const { diet, exclude_allergens, max_price, max_eta_minutes, min_spice, max_spice } =
    parseSearchQuery(text).limits;
  return {
    avoid: { diet: diet ?? null, allergens: exclude_allergens ?? [] },
    wishes: {
      ...(max_price !== undefined && { max_price, perPlate: PER_PLATE.test(text) }),
      ...(max_eta_minutes !== undefined && { max_eta_minutes }),
      ...(min_spice !== undefined && { min_spice }),
      ...(max_spice !== undefined && { max_spice }),
    },
  };
}

/** A newer diet word replaces the chat's older one, because the profile is still the floor. */
export function addAvoid(before: Avoid, now: Avoid): Avoid {
  return {
    diet: now.diet ?? before.diet,
    allergens: [...new Set([...before.allergens, ...now.allergens])],
  };
}

/** Newer wishes replace older ones of the same kind. Hot and mild are the same kind. */
export function addWishes(before: Wishes, now: Wishes): Wishes {
  const { min_spice, max_spice, ...rest } = before;
  const mentionsSpice = now.min_spice !== undefined || now.max_spice !== undefined;
  return { ...(mentionsSpice ? rest : before), ...now };
}

const smaller = (a: number | undefined, b: number | undefined) =>
  a === undefined ? b : b === undefined ? a : Math.min(a, b);

/** Puts the user's limits on whatever the model chose to search for. */
export function limitSearch(input: SearchInput, { avoid, wishes }: MessageLimits): SearchInput {
  const max_price = smaller(input.max_price, wishes.max_price);
  const max_eta_minutes = smaller(input.max_eta_minutes, wishes.max_eta_minutes);
  const statesSpice = wishes.min_spice !== undefined || wishes.max_spice !== undefined;
  const { min_spice, max_spice } = statesSpice ? wishes : input;
  const { min_spice: _, max_spice: __, ...others } = input;
  return {
    ...others,
    ...limitAvoid(input, avoid),
    ...(max_price !== undefined && { max_price }),
    ...(max_eta_minutes !== undefined && { max_eta_minutes }),
    ...(min_spice !== undefined && { min_spice }),
    ...(max_spice !== undefined && { max_spice }),
  };
}

export function limitAvoid(
  input: Pick<SearchInput, "diet" | "exclude_allergens">,
  avoid: Avoid,
): Pick<SearchInput, "diet" | "exclude_allergens"> {
  const diet = input.diet && avoid.diet ? stricterDiet(input.diet, avoid.diet) : input.diet;
  const wanted = diet ?? avoid.diet;
  return {
    ...(wanted && { diet: wanted }),
    exclude_allergens: [...new Set([...(input.exclude_allergens ?? []), ...avoid.allergens])],
  };
}

/** Why adding this would break a wish, in words the model can pass on. Null when it is fine. */
export function wishProblem(
  dish: KnownDish,
  quantity: number,
  addedSoFar: number,
  { max_price, perPlate, max_eta_minutes }: Wishes,
): string | null {
  if (max_price !== undefined) {
    const total = addedSoFar + dish.price * quantity;
    if (dish.price > max_price) {
      return `${dish.name} costs ₹${dish.price}, above the ₹${max_price} the user asked for.`;
    }
    if (!perPlate && total > max_price) {
      return `That makes ₹${total}, above the ₹${max_price} the user asked for.`;
    }
  }
  const eta = dish.eta_minutes;
  if (max_eta_minutes !== undefined && eta !== null && eta > max_eta_minutes) {
    return `${dish.name} takes ${eta} minutes, longer than the ${max_eta_minutes} the user asked for.`;
  }
  return null;
}
