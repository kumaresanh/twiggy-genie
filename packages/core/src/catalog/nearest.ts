import type { SearchView } from "../contracts/views.ts";

export type Nearest = SearchView["nearest"][number];

const MISSES: Record<Nearest["limit"], (needed: number, asked: number) => string> = {
  max_price: (needed, asked) => `costs ₹${needed}, above ₹${asked}`,
  max_eta_minutes: (needed, asked) => `takes about ${needed} minutes, not ${asked}`,
  min_spice: (needed) => `is milder, spice ${needed} of 5`,
  max_spice: (needed) => `is hotter, spice ${needed} of 5`,
};

const NO_SUCH_RESTAURANT = "No restaurant called ";
export const noSuchRestaurant = (name: string) => `${NO_SUCH_RESTAURANT}${name} delivers here.`;
export const lacksRestaurant = ({ notes }: { notes: string[] }) =>
  notes.some((note) => note.startsWith(NO_SUCH_RESTAURANT));

const NO_SUCH_WORD = "No menu here mentions ";
const ONLY_ELSEWHERE = " Restaurants in other places have it, but they do not deliver to you.";
export const noSuchWord = (words: string[], isElsewhere: boolean) =>
  `${NO_SUCH_WORD}${words.map((word) => `“${word}”`).join(" or ")}.${isElsewhere ? ONLY_ELSEWHERE : ""}`;
export const isOnlyElsewhere = ({ notes }: { notes: string[] }) =>
  notes.some((note) => note.endsWith(ONLY_ELSEWHERE));
export const missingWords = ({ notes }: { notes: string[] }) =>
  notes.find((note) => note.startsWith(NO_SUCH_WORD)) ?? null;
/** For a text that comes after the same news about more words. */
export const withoutMissingWords = (text: string) =>
  text.replace(new RegExp(`${NO_SUCH_WORD}[^.]*\\.(?:${ONLY_ELSEWHERE})?\\s*`), "");

/** Advice for an assistant that searches. Genie does not repeat it to people. */
export const SEARCH_ONE_DISH = "Search for one dish at a time.";

/** The same words for the search page, other assistants and Genie. */
export function nearestSentence({ limit, asked, needed, dish, restaurant }: Nearest): string {
  return `The closest is ${dish.name} from ${restaurant.name}. It ${MISSES[limit](needed, asked)}.`;
}
