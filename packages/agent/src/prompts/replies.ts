import {
  type AllergenProfile,
  type CartView,
  explainReconfirmation,
  type Nearest,
  nearestSentence,
  type OrderView,
  type PlaceOrderView,
  rupees,
  type SearchView,
} from "@twiggy/core";
import type { KnownDish } from "../memory/state.ts";
import type { Unclear } from "../policy/clarify.ts";

/** Sentences written by code, for moments that must be right every time. */

/** The page lists this many search results. */
export const ON_SCREEN = 3;

export const BROKEN =
  "Something went wrong on our side. Please look at your cart and orders, then try again.";
export const CUT_OFF = "Sorry, I was cut off there. Ask me again if something is missing.";
export const CHECK_ORDERS =
  "I could not confirm that order. Please look at your orders before trying again.";
export const NOT_ORDERED =
  "Okay, nothing was ordered. Your cart is still here if you want to change it.";
export const NOT_ORDERED_YET = 'Nothing is ordered yet. Say "place the order" to see it again.';
export const SEE_ABOVE = "Here is what I found. Tell me which one you want.";

/** The search says itself what is missing, closed or close to fitting. */
export function found({ match, notes }: SearchView): string {
  if (match === "exact") return SEE_ABOVE;
  const next =
    match === "alternatives"
      ? "The dishes here fit your diet and limits. Tell me which one you want."
      : "Try another dish, a higher price or a longer time.";
  return [...notes, next].join(" ");
}

export const QUESTION: Record<Unclear, string> = {
  vague:
    "What are you in the mood for: something spicy, something light, or a cuisine like Chinese or South Indian?",
  nothing_to_change:
    "Your cart is empty, so I am not sure what to change. Which dish would you like?",
};
export const WHICH_ALLERGY =
  "I want to get your allergy right. Which food should I leave out? If there is none, say none.";

const listOf = (foods: string[]) => foods.join(", ").replaceAll("_", " ");

/** Said back at once, so a misunderstanding shows before anything is in the cart. */
export function leavingOut({ known, unverified }: AllergenProfile): string {
  const foods = [...known, ...unverified];
  const limit = unverified.length
    ? ` Menus have no label for ${unverified.join(", ")}, so I can only check dish names. Please ask the restaurant too.`
    : "";
  const undo = ` If that is wrong, say "${listOf(foods.slice(0, 1))} is fine".`;
  return `Got it, I will leave out ${listOf(foods)}.${limit}${undo}`;
}

/** `saved` foods are also in the profile, and a chat never changes that. */
export function allowedAgain(foods: string[], saved: string[]): string {
  return [
    foods.length > 0 && `Okay, I no longer leave out ${listOf(foods)} in this chat.`,
    saved.length > 0 && `Your saved profile still leaves out ${listOf(saved)}.`,
  ]
    .filter(Boolean)
    .join(" ");
}
export const NO_PRICE_LIMIT = "Okay, I dropped your price limit.";

export const STALE = {
  CONFIRMATION_EXPIRED:
    "That preview was more than 5 minutes old, so nothing was ordered. Here is a fresh one. Say yes to place it.",
  CART_CHANGED:
    "The order changed after that preview, so nothing was ordered. Here is how it looks now. Say yes to place it.",
} as const;

export function placed({ items, restaurant, total, eta_minutes }: OrderView): string {
  const dishes = items.map(({ name, quantity }) => `${quantity} × ${name}`).join(", ");
  return `Order placed: ${dishes} from ${restaurant.name}, ${rupees(total)}. It should arrive in about ${eta_minutes} minutes. I will post updates here.`;
}

export const askAgain = (second: NonNullable<PlaceOrderView["second_confirmation"]>) =>
  `Nothing is ordered yet. ${explainReconfirmation(second)} Shall I still place it?`;

export const notPlaced = (reason: string) => `Nothing was ordered. ${reason}`;
export const notReady = (reason: string) => `This cart cannot be ordered yet. ${reason}`;

export const quantityChanged = (name: string, quantity: number) =>
  `Done, ${quantity} × ${name} now.`;
export const ADDED = "Added that one.";

const namesOf = (dishes: { name: string }[]) => dishes.map(({ name }) => name).join(", ");
export const removed = (dishes: { name: string }[]) => `Removed ${namesOf(dishes)}.`;

export type Language = "english" | "hinglish" | "hindi";

const HINGLISH =
  /\b(?:hai|hain|kya|mujhe|chahiye|karo|kardo|dikhao|batao|wala|wali|kuch|khana|teekha|teekhi|nahi|nahin|aur|mera|meri|abhi|jaldi|sasta|ke|ka|ki|se)\b/i;

export function languageOf(text: string): Language {
  if (/[\u0900-\u097f]/.test(text)) return "hindi";
  return HINGLISH.test(text) ? "hinglish" : "english";
}

/** What Twiggy knows about a dish. The model never says these facts, so it cannot get them wrong. */
export function chosen(dish: KnownDish, language: Language): string {
  const { name, restaurant, price, eta_minutes: eta, spice_level: spice, allergens } = dish;
  const cost = rupees(price);
  const has = allergens && listOf(allergens);
  const facts = {
    english: [
      `${name} from ${restaurant}: ${cost}`,
      eta !== null && `, about ${eta} minutes`,
      spice !== null && `, spice ${spice} of 5`,
      ".",
      has && ` The menu lists ${has}.`,
      has === "" && " The menu lists no allergens, but only the restaurant can confirm that.",
    ],
    hinglish: [
      `${restaurant} se ${name}: ${cost}`,
      eta !== null && `, lagbhag ${eta} minute`,
      spice !== null && `, teekhapan 5 mein se ${spice}`,
      ".",
      has && ` Menu mein ${has} likha hai.`,
      has === "" && " Menu mein koi allergen nahi likha, par pakka restaurant hi bata sakta hai.",
    ],
    hindi: [
      `${restaurant} से ${name}: ${cost}`,
      eta !== null && `, लगभग ${eta} मिनट`,
      spice !== null && `, तीखापन 5 में से ${spice}`,
      "।",
      has && ` मेन्यू में ${has} लिखा है।`,
      has === "" && " मेन्यू में कोई एलर्जन नहीं लिखा है, पर पक्का रेस्टोरेंट ही बता सकता है।",
    ],
  };
  return facts[language].filter(Boolean).join("");
}

export const ONLY_FACTS =
  "I can only tell you what Twiggy's menus and your orders say, and they do not answer that. Tell me a dish, a taste or a price, and I will look.";

export const takeNearest = (nearest: Nearest) => `${nearestSentence(nearest)} Shall I take it?`;
export const replaceCart = ({ restaurant, items }: CartView, dish: KnownDish) =>
  `One order comes from one restaurant. Shall I replace ${namesOf(items)} from ${restaurant?.name} with ${dish.name} from ${dish.restaurant} (${rupees(dish.price)})?`;

export const usual = (restaurant: string) => `Your usual from ${restaurant}.`;

const PROGRESS: Record<OrderView["status"], string> = {
  PLACED: "is waiting for the restaurant",
  ACCEPTED: "was accepted by the restaurant",
  PREPARING: "is being cooked",
  OUT_FOR_DELIVERY: "is on the way",
  DELIVERED: "was delivered",
  CANCELLED: "is cancelled",
};
export function statusOf({ restaurant, status, minutes_left }: OrderView): string {
  const left = minutes_left > 0 ? ` About ${minutes_left} minutes left.` : "";
  return `Your order from ${restaurant.name} ${PROGRESS[status]}.${left}`;
}

export const NO_ORDERS = "You have no orders yet. Tell me what you would like to eat.";

export const NO_ORDER_TO_CANCEL = "There is no order that can be cancelled.";
export const NOTHING_CANCELLED = "Okay, I cancelled nothing.";
export function tooLate(order: OrderView): string {
  const rule = " An order can be cancelled until cooking starts.";
  return `${statusOf(order)}${order.status === "CANCELLED" ? "" : rule}`;
}
export const earlierOrderStays = ({ restaurant }: OrderView) =>
  `Nothing new was ordered. Your earlier order from ${restaurant.name} stays. To cancel that one, say: cancel my order from ${restaurant.name}.`;
/** Oldest first, so that "the last one" on the list is also the latest order. */
export function whichOrder(newestFirst: OrderView[]): string {
  const orders = newestFirst
    .toReversed()
    .map(({ restaurant, total }) => `${restaurant.name} (${rupees(total)})`);
  return orders.length === 1
    ? `Should I cancel your order from ${orders[0]}?`
    : `Which order should I cancel: ${orders.join(" or ")}?`;
}

export function cart({ restaurant, items, total }: CartView): string {
  if (!restaurant || items.length === 0) return "Your cart is empty. What would you like to eat?";
  const dishes = items.map(({ name, quantity }) => `${quantity} × ${name}`).join(", ");
  return `Your cart from ${restaurant.name}: ${dishes}. The total is ${rupees(total)}. Say "place the order" when you are ready.`;
}
