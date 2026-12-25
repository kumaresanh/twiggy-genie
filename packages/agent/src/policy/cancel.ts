import { hindiToLatin, type OrderView, wordsIn } from "@twiggy/core";
import { readChoice } from "./choice.ts";
import { readConsent } from "./consent.ts";

/** Which order the user wants to cancel. Only code cancels, because nobody can undo it. */

const THE_ORDER = String.raw`(?:it|this|that|(?:the|my)\s+order|what(?:ever)?\s+(?:you|i)\s+(?:just\s+)?ordered)`;
/** Read generously, because Genie cancels only when nothing else is said, and asks otherwise. */
const CANCEL = new RegExp(
  [
    String.raw`\bcancel\b(?!\s+(?:(?:the|my|that)\s+)*(?:policy|fees?|charges?|price|budget|limit))`,
    String.raw`\bcall\s+(?:${THE_ORDER}\s+off|off\s+${THE_ORDER})\b`,
    String.raw`\b(?:stop|abort|revoke|undo)\s+(?:(?:the|my|this)\s+)?order\b`,
    String.raw`\border\s+(?:radd|rok)\b`,
  ].join("|"),
  "i",
);
/** Not instructions: they ask about something, or speak about a condition. */
const ASKS_ABOUT =
  /^\s*(?:(?:please\s+)?(?:tell|show|explain)\s+(?:me|us)\s+)?(?:how|why|what|when|where|which|who|should|shall|did|do|does|is|are|was|were|will\s+(?:it|i)|(?:can|could|may)\s+i|if|kya|kaise|kab|kyun?|kyon)\b/i;
const POLITE_QUESTION = /^\s*(?:please|(?:can|could|will|would)\s+you)\b/i;
/** "Don't cancel" and "cancel mat karo". In "cancel it, I don't want it" the "don't" is a reason. */
const NEGATED =
  /\b(?:don['’]?t|do\s+not|won['’]?t|will\s+not|can['’]?t|not|never|nothing|no\s+need|without)\b.*\b(?:cancel|off|order)\b|\b(?:mat|nahi|na\s+kar\w*)\b/i;
const MISSPELLED = /\bcanc(?:el{2,}|le)\b/gi;
const FROM_THE_CART = /\bcart\b|\bfrom\s+(?:my|the)\b/i;

const SENTENCE = /[^.,!?;\n]+[.,!?;\n]*/g;
/** After these words comes the next wish or a reason: "cancel it and order a dosa instead". */
const NEXT_WISH = /\b(?:and|then|but|aur|phir|lekin|because|since|kyunki|as\s+i)\b/i;
/** "When the rider comes, cancel it" does not mean now. */
const CONDITION = /^\s*(?:if|when|once|after|until|unless|agar|jab)\b/i;

export interface CancelRequest {
  /** Only these words may name the order. The next dish must not pick what gets cancelled. */
  order: string;
  next: string;
}

/** Null when the message does not ask to cancel an order. */
export function readCancel(text: string): CancelRequest | null {
  const latin = hindiToLatin(text).replace(MISSPELLED, "cancel");
  if (FROM_THE_CART.test(latin)) return null;
  const sentences = latin.match(SENTENCE) ?? [];
  for (const [index, sentence] of sentences.entries()) {
    if (ASKS_ABOUT.test(sentence)) continue;
    if (sentence.includes("?") && !POLITE_QUESTION.test(sentence)) continue;
    const clauses = sentence.split(NEXT_WISH);
    const at = clauses.findIndex((clause) => CANCEL.test(clause.trim()) && !NEGATED.test(clause));
    const order = clauses[at];
    if (order === undefined) continue;
    const next = [...clauses.slice(at + 1), ...sentences.slice(index + 1)].join(" ").trim();
    const before = sentences[index - 1] ?? "";
    return { order: CONDITION.test(before) ? before + order : order, next };
  }
  return null;
}

export const canStillCancel = ({ status }: OrderView) =>
  status === "PLACED" || status === "ACCEPTED";

const LATEST = /\b(?:latest|last|newest|recent|aakhri)\b/i;
const ALL = /\b(?:all|both|everything|dono|sab|saare)\b/i;
/** The words of a plain cancel. Any other word names an order, or makes Genie ask first. */
const PLAIN = new Set(
  "cancel call off what whatever ordered radd please pls plz just now abhi jaldi asap immediately can could will would you i d mujhe want like to ok okay yes haan ji hey hi sorry oops actually genie bhai bro yaar the my mera meri this that it isko ise yeh ye woh usko order from of wala wali one latest last newest recent aakhri first second third both all everything dono sab saare kar karo karna krna hai do de dijiye kardo kardijiye krdo".split(
    " ",
  ),
);
const SAYS_ORDER = /\border\b/i;
/** "Can you cancel orders" asks what Genie can do. "Cancel all my orders" does not. */
const namesIn = (text: string) =>
  wordsIn(text).filter(
    (word) => !PLAIN.has(word) && !/^\d$/.test(word) && !(word === "orders" && ALL.test(text)),
  );
const wordsOf = ({ restaurant, items, total }: OrderView) =>
  new Set(wordsIn([restaurant.name, ...items.map(({ name }) => name), total].join(" ")));
/** "Cancel it tomorrow" and "both are late" say more than which order, so they cancel nothing. */
const isPlain = (text: string, orders: OrderView[]) =>
  namesIn(text).every((word) => orders.some((order) => wordsOf(order).has(word)));

/** The orders whose restaurant, dishes or total the words name best. None when they fit no order. */
function ordersNamed(text: string, orders: OrderView[]): OrderView[] {
  const scored = orders.map((order) => {
    const own = wordsOf(order);
    const named = namesIn(text).filter((word) => own.has(word)).length;
    // "Chaat Hub 2": the number only chooses between places that are named.
    const numbers = wordsIn(text).filter((word) => /^\d$/.test(word) && own.has(word)).length;
    return { order, score: named > 0 ? named * 10 + numbers : 0 };
  });
  const best = Math.max(1, ...scored.map(({ score }) => score));
  return scored.filter(({ score }) => score === best).map(({ order }) => order);
}

/** "Cancel the raita" is about the cart when raita is in it. */
export function namesDish({ order }: CancelRequest, dishes: string[]): boolean {
  const inCart = new Set(wordsIn(dishes.join(" ")));
  return !SAYS_ORDER.test(order) && namesIn(order).some((word) => inCart.has(word));
}

/**
 * While something else is open, "cancel" means that: a preview, an offer, or the cart on the screen.
 * An earlier order needs its name. While Genie asks to order, "my order" is not enough either.
 */
export function meansEarlierOrder(
  { order }: CancelRequest,
  orders: OrderView[],
  isOrdering: boolean,
): boolean {
  if (ordersNamed(order, orders).length > 0) return true;
  return SAYS_ORDER.test(order) ? !isOrdering || LATEST.test(order) : /\borders\b/i.test(order);
}

/** What to do about a wish to cancel. "Tell" means that it is too late, or that there is no order. */
export type Cancellation =
  { act: "cancel" | "ask"; orders: OrderView[] } | { act: "tell"; order: OrderView | undefined };

/** `orders` are newest first. `listed` are the ones Genie just asked about, if it did. */
export function ordersToCancel(
  request: string,
  orders: OrderView[],
  listed: OrderView[] = [],
): Cancellation {
  const pointedAt = listed.length > 0 ? listed : orders;
  const named = namesIn(request).length > 0 ? ordersNamed(request, orders) : pointedAt;
  const meant = LATEST.test(request) ? named.slice(0, 1) : named;
  const open = meant.filter(canStillCancel);
  const anyOpen = orders.filter(canStillCancel);
  if (anyOpen.length === 0 || (meant.length > 0 && open.length === 0)) {
    return { act: "tell", order: meant[0] };
  }
  // The dishes of an order cannot be cancelled one by one, so "cancel the idli" is asked back.
  const isPart = open.some(({ items }) => {
    const plates = items.reduce((sum, { quantity = 1 }) => sum + quantity, 0);
    const names = items.map(({ name }) => name);
    return plates > 1 && namesDish({ order: request, next: "" }, names);
  });
  // An older order is not meant just because the newest one can no longer be cancelled.
  const isClear =
    open.length > 0 &&
    isPlain(request, open) &&
    !isPart &&
    (ALL.test(request) || (open.length === 1 && open[0] === meant[0]));
  return { act: isClear ? "cancel" : "ask", orders: open.length > 0 ? open : anyOpen };
}

const LONGEST_ANSWER_WORDS = 5;
const NEW_REQUEST =
  /\?|^\s*(?:order|get|add|give|bring|show|track|make|i\s+(?:want|need)|where|what|when|how|is|can)\b/i;
const KEEP =
  /\b(?:keep|none|nothing|neither|leave|rehne|let|nahi|not|don['’]?t|(?:everything|all|sab)\s+(?:is\s+)?(?:ok|okay|good|fine|th(?:ee|i)k))\b/i;

/** The answer to "which order?". Null when the message is about something else. */
export function ordersChosen(text: string, listed: OrderView[]): Cancellation | "keep" | null {
  const latin = hindiToLatin(text);
  const consent = readConsent(text);
  if (consent === "no" || KEEP.test(latin)) return "keep";
  if (NEW_REQUEST.test(latin) || wordsIn(text).length > LONGEST_ANSWER_WORDS) return null;
  if (!isPlain(latin, listed)) {
    const isAboutThem = ordersNamed(latin, listed).length > 0 || ALL.test(latin);
    return isAboutThem ? { act: "ask", orders: listed } : null;
  }
  const oldestFirst = listed.toReversed();
  const place = oldestFirst[readChoice(text) ?? -1] ?? (LATEST.test(latin) ? listed[0] : undefined);
  if (place) return { act: "cancel", orders: [place] };
  if (ALL.test(latin)) return { act: "cancel", orders: listed };
  const named = consent === "yes" ? listed : ordersNamed(latin, listed);
  if (named.length === 0) return null;
  return { act: named.length === 1 ? "cancel" : "ask", orders: named };
}
