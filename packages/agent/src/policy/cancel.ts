import { hindiToLatin, isSmallTalk, type OrderView, wordsIn } from "@twiggy/core";
import { readChoice } from "./choice.ts";
import { readConsent } from "./consent.ts";

/** Which order the user wants to cancel. Only code cancels, because nobody can undo it. */

/** "Cancel" as an instruction: at the start of a thought, or after words like "please" and "order". */
const CANCEL = new RegExp(
  [
    String.raw`(?:^|\b(?:please|pls|and|just|now|then|so|ok|okay|yes|haan|actually|sorry|you|to|bhai|genie|order|it|isko|ise|yeh?|usko|woh?)\s+)cancel\b(?!\s+(?:policy|fees?|charges?))`,
    String.raw`\bcall\s+(?:(?:it|this|that|(?:the|my)\s+order)\s+)?off\b`,
    String.raw`\border\s+radd\b`,
  ].join("|"),
  "i",
);
/** Not instructions: they ask about something, or speak about a condition. */
const ASKS_ABOUT =
  /^\s*(?:(?:please\s+)?(?:tell|show|explain)\s+(?:me|us)\s+)?(?:how|why|what|when|where|which|who|should|shall|did|do|does|is|are|was|were|will\s+(?:it|i)|(?:can|could|may)\s+i|if|kya|kaise|kab|kyun?|kyon)\b/i;
const POLITE_QUESTION = /^\s*(?:please|(?:can|could|will|would)\s+you)\b/i;
const NEGATED =
  /\b(?:don['’]?t|do\s+not|won['’]?t|will\s+not|can['’]?t|not|never|no\s+need|without|mat|nahi|na\s+kar\w*)\b/i;
const FROM_THE_CART = /\bcart\b|\bfrom\s+(?:my|the)\b/i;

const SENTENCE = /[^.,!?;\n]+[.,!?;\n]*/g;
/** After these words comes the next wish: "cancel it and order a dosa instead". */
const NEXT_WISH = /\b(?:and|then|but|aur|phir|lekin)\b/i;

export interface CancelRequest {
  /** Only these words may name the order. The next dish must not pick what gets cancelled. */
  order: string;
  next: string;
}

/** Null when the message does not ask to cancel an order. */
export function readCancel(text: string): CancelRequest | null {
  const latin = hindiToLatin(text);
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
    return { order, next };
  }
  return null;
}

export const canStillCancel = ({ status }: OrderView) =>
  status === "PLACED" || status === "ACCEPTED";

const LATEST = /\b(?:latest|last|newest|recent|aakhri)\b/i;
const ALL = /\b(?:all|both|everything|dono|sab|saare)\b/i;
/** These ask for the action, or point at an order without naming it. */
const POINTERS = new Set(
  "cancel call radd kardo kardijiye latest last newest recent aakhri both dono sab saare".split(
    " ",
  ),
);
const namesIn = (text: string) =>
  wordsIn(text).filter((word) => !POINTERS.has(word) && (!isSmallTalk(word) || /^\d\d/.test(word)));

/** The orders whose restaurant, dishes or total the words name best. None when they fit no order. */
function ordersNamed(text: string, orders: OrderView[]): OrderView[] {
  const scored = orders.map((order) => {
    const { restaurant, items, total } = order;
    const own = new Set(
      wordsIn([restaurant.name, ...items.map(({ name }) => name), total].join(" ")),
    );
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
  return !/\border\b/i.test(order) && namesIn(order).some((word) => inCart.has(word));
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
  // An older order is not meant just because the newest one can no longer be cancelled.
  const isClear =
    open.length > 0 && (ALL.test(request) || (open.length === 1 && open[0] === meant[0]));
  return { act: isClear ? "cancel" : "ask", orders: open.length > 0 ? open : anyOpen };
}

const LONGEST_ANSWER_WORDS = 5;
const NEW_REQUEST =
  /\?|^\s*(?:order|get|add|give|bring|show|track|make|i\s+want|where|what|when|how|is|can)\b/i;
const KEEP = /\b(?:keep|none|nothing|neither|leave|rehne|let|nahi|not|don['’]?t)\b/i;

/** The answer to "which order?". Null when the message is about something else. */
export function ordersChosen(text: string, listed: OrderView[]): Cancellation | "keep" | null {
  const latin = hindiToLatin(text);
  const consent = readConsent(text);
  if (consent === "no" || KEEP.test(latin)) return "keep";
  if (NEW_REQUEST.test(latin) || wordsIn(text).length > LONGEST_ANSWER_WORDS) return null;
  const oldestFirst = listed.toReversed();
  const place = oldestFirst[readChoice(text) ?? -1] ?? (LATEST.test(latin) ? listed[0] : undefined);
  if (place) return { act: "cancel", orders: [place] };
  if (ALL.test(latin)) return { act: "cancel", orders: listed };
  const named = consent === "yes" ? listed : ordersNamed(latin, listed);
  if (named.length === 0) return null;
  return { act: named.length === 1 ? "cancel" : "ask", orders: named };
}
