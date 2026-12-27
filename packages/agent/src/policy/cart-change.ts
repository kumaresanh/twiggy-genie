import { type CartView, closestWords, isSmallTalk, parseSearchQuery, wordsIn } from "@twiggy/core";
import { readChoice } from "./choice.ts";
import { isPlainSpoken } from "./consent.ts";
import { amountOf } from "./quantity.ts";

/** What a message wants for one dish in the cart: so many plates, more or fewer, or another dish. */
export type Change = { to: number } | { by: number } | { wanted: string };
/** `which` is how the message names the dish. "It" and "the paneer" are for `linesMeant`. */
export type CartChange = Change & { which: string };

const POLITE =
  "(?:(?:please|ok|okay|yes|yeah|haan|no|and|but|par|lekin|actually|sorry|can you|could you|bhai|ab) )*";
const PLEASE = "(?: (?:please|bhai|yaar|na))*";
const TO_AMOUNT = [
  new RegExp(`^${POLITE}(?:make|change) (.+?)(?: to)? (\\w+)(?: plates?)?${PLEASE}$`),
  new RegExp(`^${POLITE}(?:make|need|want)()(?: it)? (\\w+)(?: plates?)?${PLEASE}$`),
  new RegExp(`^${POLITE}(?:(.*?) )??(\\w+)(?: plates?)? ka?r (?:do|dijiye|dena)$`),
  new RegExp(`^${POLITE}()(\\w+) plat(?:es?)?(?: (?:laga|kar|de|bhej) ?do)?${PLEASE}$`),
];
const MORE = [
  new RegExp(`^${POLITE}(?:add |give me |get me )?(\\w+) (more|less|extra)(?: (.+?))?${PLEASE}$`),
  new RegExp(`^${POLITE}(?:add )?(another)()(?: (.+?))?${PLEASE}$`),
  new RegExp(`^${POLITE}(ek|do) aur()(?: (.+?))??${PLEASE}(?: (?:de|kar|daal) do)?$`),
];
const REMOVE = [
  new RegExp(
    `^${POLITE}(?:remove|delete|drop|take (?:out|off|away)|get rid of|hatao|hata do|nikalo|nikal do) (.+?)(?: from (?:my |the )?(?:cart|order|basket))?${PLEASE}$`,
  ),
  new RegExp(`^${POLITE}(.+?) (?:hatao|hata ?do|hata dijiye|nikalo|nikal ?do|rehne ?do)$`),
  new RegExp(`^${POLITE}(?:clear|empty) (?:my |the )?(cart|basket)${PLEASE}$`),
  /^(?:(it|ise|isko|ye|yeh) )?(?:remove|hatao|hata do)$/,
];
const SWAP = [
  new RegExp(`^${POLITE}(?:swap|replace|exchange|switch|change) (.+?) (?:for|with|to|by) (.+)$`),
  /^(.+?) k[ei] (?:jagah|badle)(?: (?:mein|me|par))? (.+)$/,
  /^(.+?) (?:hatao|hata do|hata ke|hatake) (?:aur )?(.+)$/,
  new RegExp(`^${POLITE}(?:swap|replace|badlo|badal do) (.+)$`),
];
const INSTEAD_OF = new RegExp(`^${POLITE}(.+?) instead of (.+)$`);
const INSTEAD = new RegExp(`^${POLITE}(.+?) instead${PLEASE}$`);
/** "Something less spicy" compares with the dish on the table, and names no other. */
const COMPARES =
  /\b(?:(?:less|more) spicy|milder|spicier|cheaper|faster|something else|(?:kam|zyada) (?:teekh[aei]|spicy)|(?:teekh[aei]|spicy) (?:kam|zyada)|sast[aei]|kuch aur)\b/;
const EVERYTHING = /^(?:everything|all|it all|all of (?:it|them)|cart|basket|sab(?: kuch)?|poora)$/;
/** "Remove the fee" names something, but no dish. These words can mean any dish. */
const ANY_LINE =
  /^$|\b(?:it|that|this|them|these|those|ones?|dish|plates?|ise|isko|ye|yeh|woh?|usko|for)\b/;
const NEVER = /\b(?:not|don t|dont|never|nahi|mat|nothing)\b/;

/** Longer messages say more than one thing. It also keeps the patterns above fast. */
const LONGEST_CHANGE = 100;
const ANOTHER_DISH = "something else";
const contentOf = (text: string) => wordsIn(text).filter((word) => !isSmallTalk(word));

/** Reads a change that needs no judgement. Null for anything less clear. */
export function readCartChange(text: string): CartChange | null {
  const words = wordsIn(text).join(" ");
  if (words.length > LONGEST_CHANGE || !isPlainSpoken(text) || NEVER.test(words)) return null;
  for (const pattern of TO_AMOUNT) {
    const [, which = "", amount] = pattern.exec(words) ?? [];
    const to = amountOf(amount);
    if (to && Number.isInteger(to)) return { which, to };
  }
  for (const pattern of MORE) {
    const [, amount, direction, which = ""] = pattern.exec(words) ?? [];
    const plates = amount === "another" ? 1 : amountOf(amount);
    if (plates && Number.isInteger(plates)) {
      return { which, by: direction === "less" ? -plates : plates };
    }
  }
  for (const pattern of REMOVE) {
    const found = pattern.exec(words);
    if (!found) continue;
    const which = found[1] ?? "it";
    const [first, ...others] = which.split(" ");
    const plates = first === "a" ? undefined : amountOf(first);
    return plates ? { which: others.join(" ") || "it", by: -plates } : { which, to: 0 };
  }
  for (const pattern of SWAP) {
    const [, which, wanted = ANOTHER_DISH] = pattern.exec(words) ?? [];
    if (which) return { which, wanted };
  }
  const [, wanted, which] = INSTEAD_OF.exec(words) ?? [];
  if (wanted && which) return { which, wanted };
  const other = INSTEAD.exec(words)?.[1];
  if (other) return { which: "it", wanted: other };
  const comparesOnly =
    COMPARES.test(words) && contentOf(parseSearchQuery(words).query).length === 0;
  return comparesOnly ? { which: "it", wanted: words } : null;
}

/** The lines of the cart that "it", "the first one", "the paneer" or "everything" can mean. */
export function linesMeant(which: string, items: CartView["items"]): CartView["items"] {
  if (EVERYTHING.test(which)) return items;
  const place = /\blast\b/.test(which) ? items.length - 1 : readChoice(which);
  if (place !== null) return items.slice(place, place + 1);
  const named = contentOf(which);
  if (named.length === 0) return ANY_LINE.test(which) ? items : [];
  return items.filter(({ name }) => {
    const own = wordsIn(name);
    return named.every((word) => own.includes(word) || closestWords(word, own).length > 0);
  });
}

export const meansEverything = (which: string) => EVERYTHING.test(which);
